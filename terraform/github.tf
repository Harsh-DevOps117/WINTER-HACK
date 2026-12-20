variable "github_repository" {
  type    = string
  default = "Harsh-DevOps117/WINTER-HACK"
}
variable "github_owner_id" {
  type    = string
  default = "217444297"
}
variable "github_repository_id" {
  type    = string
  default = "1504458743"
}
locals {
  github_oidc_subject = "repo:${split("/", var.github_repository)[0]}@${var.github_owner_id}/${split("/", var.github_repository)[1]}@${var.github_repository_id}:ref:refs/heads/main"
}
resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}
resource "aws_iam_role" "github_deploy" {
  name                 = "${local.name}-github-deploy"
  max_session_duration = 3600
  assume_role_policy = jsonencode({ Version = "2012-10-17", Statement = [{
    Effect = "Allow", Principal = { Federated = aws_iam_openid_connect_provider.github.arn }, Action = "sts:AssumeRoleWithWebIdentity",
    Condition = { StringEquals = {
      "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com",
      "token.actions.githubusercontent.com:sub" = local.github_oidc_subject
    } }
  }] })
}
resource "aws_iam_role_policy" "github_deploy" {
  role = aws_iam_role.github_deploy.id
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    { Sid = "RegistryLogin", Effect = "Allow", Action = "ecr:GetAuthorizationToken", Resource = "*" },
    { Sid = "ReleaseImage", Effect = "Allow", Action = ["ecr:BatchCheckLayerAvailability", "ecr:InitiateLayerUpload", "ecr:UploadLayerPart", "ecr:CompleteLayerUpload", "ecr:PutImage", "ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer", "ecr:DescribeImages"], Resource = aws_ecr_repository.web.arn },
    { Sid = "ReleaseWorkers", Effect = "Allow", Action = ["lambda:GetFunction", "lambda:GetFunctionConfiguration", "lambda:UpdateFunctionCode"], Resource = [for name in ["monitor", "notify"] : "${local.prefix}:lambda:${var.region}:${local.account}:function:${local.name}-${name}"] },
    { Sid = "ReleaseWeb", Effect = "Allow", Action = ["ecs:DescribeExpressGatewayService", "ecs:UpdateExpressGatewayService", "ecs:DescribeServices"], Resource = "${local.prefix}:ecs:${var.region}:${local.account}:service/${local.name}/${local.name}-web" },
    { Sid = "CreateReleaseRevision", Effect = "Allow", Action = "ecs:RegisterTaskDefinition", Resource = "*" },
    { Sid = "PassExistingTaskRoles", Effect = "Allow", Action = "iam:PassRole", Resource = [for suffix in ["web", "web-execution"] : "${local.prefix}:iam::${local.account}:role/${local.name}-${suffix}"], Condition = { StringEquals = { "iam:PassedToService" = "ecs-tasks.amazonaws.com" } } },
    { Sid = "PassExistingInfrastructureRole", Effect = "Allow", Action = "iam:PassRole", Resource = "${local.prefix}:iam::${local.account}:role/${local.name}-web-infrastructure", Condition = { StringEquals = { "iam:PassedToService" = "ecs.amazonaws.com" } } }
  ] })
}
