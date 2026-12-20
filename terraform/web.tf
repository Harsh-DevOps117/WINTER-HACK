resource "aws_ecr_repository" "web" {
  name                 = local.name
  image_tag_mutability = "IMMUTABLE"
  force_delete         = false
  image_scanning_configuration { scan_on_push = true }
  encryption_configuration { encryption_type = "AES256" }
}
resource "aws_ecr_lifecycle_policy" "web" {
  repository = aws_ecr_repository.web.name
  policy     = jsonencode({ rules = [{ rulePriority = 1, description = "Remove untagged build layers after 7 days", selection = { tagStatus = "untagged", countType = "sinceImagePushed", countUnit = "days", countNumber = 7 }, action = { type = "expire" } }] })
}
resource "aws_iam_role" "ecr_access" {
  count              = var.enable_web ? 1 : 0
  name               = "${local.name}-ecr-access"
  assume_role_policy = jsonencode({ Version = "2012-10-17", Statement = [{ Effect = "Allow", Principal = { Service = "build.apprunner.amazonaws.com" }, Action = "sts:AssumeRole" }] })
}
resource "aws_iam_role_policy" "ecr_access" {
  count = var.enable_web ? 1 : 0
  role  = aws_iam_role.ecr_access[0].id
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    { Effect = "Allow", Action = "ecr:GetAuthorizationToken", Resource = "*" },
    { Effect = "Allow", Action = ["ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer", "ecr:DescribeImages", "ecr:BatchCheckLayerAvailability"], Resource = aws_ecr_repository.web.arn }
  ] })
}
resource "aws_iam_role" "web" {
  count              = var.enable_web ? 1 : 0
  name               = "${local.name}-web"
  assume_role_policy = jsonencode({ Version = "2012-10-17", Statement = [{ Effect = "Allow", Principal = { Service = "tasks.apprunner.amazonaws.com" }, Action = "sts:AssumeRole" }] })
}
resource "aws_iam_role_policy" "web" {
  count = var.enable_web ? 1 : 0
  role  = aws_iam_role.web[0].id
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    { Effect = "Allow", Action = ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem"], Resource = [aws_dynamodb_table.journeys.arn, "${aws_dynamodb_table.journeys.arn}/index/admin"] },
    { Effect = "Allow", Action = ["sns:CreateTopic", "sns:Subscribe", "sns:GetSubscriptionAttributes", "sns:ListSubscriptionsByTopic"], Resource = ["${local.prefix}:sns:${var.region}:${local.account}:${local.name}-user-*", "${local.prefix}:sns:${var.region}:${local.account}:${local.name}-user-*:*"] },
    { Effect = "Allow", Action = ["cognito-idp:AdminListGroupsForUser"], Resource = aws_cognito_user_pool.travellers.arn },
    { Effect = "Allow", Action = ["ssm:GetParameters", "ssm:GetParameter"], Resource = [local.secrets.SESSION_SECRET] }
  ] })
}
resource "aws_apprunner_auto_scaling_configuration_version" "web" {
  count                           = var.enable_web ? 1 : 0
  auto_scaling_configuration_name = local.name
  min_size                        = 1
  max_size                        = 2
  max_concurrency                 = 50
}
resource "aws_apprunner_service" "web" {
  count                          = var.enable_web ? 1 : 0
  service_name                   = local.name
  auto_scaling_configuration_arn = aws_apprunner_auto_scaling_configuration_version.web[0].arn
  source_configuration {
    auto_deployments_enabled = false
    authentication_configuration { access_role_arn = aws_iam_role.ecr_access[0].arn }
    image_repository {
      image_identifier      = "${aws_ecr_repository.web.repository_url}:${var.web_image_tag}"
      image_repository_type = "ECR"
      image_configuration {
        port                          = "3000"
        runtime_environment_variables = { NODE_ENV = "production", HOSTNAME = "0.0.0.0", DATA_MODE = "aws", TRAIN_PROVIDER = "railkit", AWS_REGION = var.region, DYNAMODB_TABLE = aws_dynamodb_table.journeys.name, COGNITO_USER_POOL_ID = aws_cognito_user_pool.travellers.id, COGNITO_CLIENT_ID = aws_cognito_user_pool_client.web.id, SNS_USER_TOPIC_PREFIX = "${local.prefix}:sns:${var.region}:${local.account}:${local.name}-user-", SNS_KMS_KEY_ARN = aws_kms_key.notifications.arn }
        runtime_environment_secrets   = { SESSION_SECRET = local.secrets.SESSION_SECRET }
      }
    }
  }
  instance_configuration {
    cpu               = "1024"
    memory            = "2048"
    instance_role_arn = aws_iam_role.web[0].arn
  }
  health_check_configuration {
    protocol            = "HTTP"
    path                = "/api/health"
    interval            = 10
    timeout             = 5
    healthy_threshold   = 1
    unhealthy_threshold = 5
  }
  depends_on = [aws_iam_role_policy.web, aws_iam_role_policy.ecr_access]
}
