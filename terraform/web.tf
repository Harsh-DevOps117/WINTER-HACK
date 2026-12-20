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
resource "aws_iam_role" "web_execution" {
  count              = var.enable_web ? 1 : 0
  name               = "${local.name}-web-execution"
  assume_role_policy = local.ecs_task_trust
}
resource "aws_iam_role_policy" "web_execution" {
  count = var.enable_web ? 1 : 0
  role  = aws_iam_role.web_execution[0].id
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    { Effect = "Allow", Action = "ecr:GetAuthorizationToken", Resource = "*" },
    { Effect = "Allow", Action = ["ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer", "ecr:BatchCheckLayerAvailability"], Resource = aws_ecr_repository.web.arn },
    { Effect = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents"], Resource = "${aws_cloudwatch_log_group.web[0].arn}:*" },
    { Effect = "Allow", Action = "ssm:GetParameters", Resource = local.secrets.SESSION_SECRET }
  ] })
}
locals {
  ecs_task_trust = jsonencode({ Version = "2012-10-17", Statement = [{
    Effect    = "Allow", Principal = { Service = "ecs-tasks.amazonaws.com" }, Action = "sts:AssumeRole",
    Condition = { StringEquals = { "aws:SourceAccount" = local.account }, ArnLike = { "aws:SourceArn" = "${local.prefix}:ecs:${var.region}:${local.account}:*" } }
  }] })
}
resource "aws_iam_role" "web_infrastructure" {
  count              = var.enable_web ? 1 : 0
  name               = "${local.name}-web-infrastructure"
  assume_role_policy = jsonencode({ Version = "2012-10-17", Statement = [{ Effect = "Allow", Principal = { Service = "ecs.amazonaws.com" }, Action = "sts:AssumeRole" }] })
}
resource "aws_iam_role_policy_attachment" "web_infrastructure" {
  count      = var.enable_web ? 1 : 0
  role       = aws_iam_role.web_infrastructure[0].name
  policy_arn = "${local.prefix}:iam::aws:policy/service-role/AmazonECSInfrastructureRoleforExpressGatewayServices"
}
resource "aws_cloudwatch_log_group" "web" {
  count             = var.enable_web ? 1 : 0
  name              = "/ecs/${local.name}-web"
  retention_in_days = 14
}
resource "aws_iam_role" "web" {
  count              = var.enable_web ? 1 : 0
  name               = "${local.name}-web"
  assume_role_policy = local.ecs_task_trust
}
resource "aws_iam_role_policy" "web" {
  count = var.enable_web ? 1 : 0
  role  = aws_iam_role.web[0].id
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    { Effect = "Allow", Action = ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem"], Resource = [aws_dynamodb_table.journeys.arn, "${aws_dynamodb_table.journeys.arn}/index/admin"] },
    { Effect = "Allow", Action = ["sns:CreateTopic", "sns:Subscribe", "sns:GetSubscriptionAttributes", "sns:ListSubscriptionsByTopic"], Resource = ["${local.prefix}:sns:${var.region}:${local.account}:${local.name}-user-*"] },
    { Effect = "Allow", Action = ["cognito-idp:AdminListGroupsForUser"], Resource = aws_cognito_user_pool.travellers.arn },
    { Effect = "Allow", Action = ["ssm:GetParameters", "ssm:GetParameter"], Resource = concat([local.secrets.SESSION_SECRET], var.railkit_enabled ? [local.secrets.RAILKIT_API_KEY] : [], var.assistant_enabled ? [local.secrets.GROQ_API_KEY] : []) }
  ] })
}
resource "aws_ecs_cluster" "web" {
  count = var.enable_web ? 1 : 0
  name  = local.name
}
resource "aws_ecs_express_gateway_service" "web" {
  count                   = var.enable_web ? 1 : 0
  service_name            = "${local.name}-web"
  cluster                 = aws_ecs_cluster.web[0].arn
  execution_role_arn      = aws_iam_role.web_execution[0].arn
  infrastructure_role_arn = aws_iam_role.web_infrastructure[0].arn
  task_role_arn           = aws_iam_role.web[0].arn
  cpu                     = "256"
  memory                  = "512"
  health_check_path       = "/api/health"
  wait_for_steady_state   = true
  scaling_target          = [{ min_task_count = 1, max_task_count = 2, auto_scaling_metric = "AVERAGE_CPU", auto_scaling_target_value = 70 }]
  primary_container {
    image                  = "${aws_ecr_repository.web.repository_url}:${var.web_image_tag}"
    container_port         = 3000
    aws_logs_configuration = [{ log_group = aws_cloudwatch_log_group.web[0].name, log_stream_prefix = "web" }]
    dynamic "environment" {
      for_each = {
        NODE_ENV                 = "production", HOSTNAME = "0.0.0.0", PORT = "3000", DATA_MODE = "aws", REQUIRE_REAL_EMAIL = "true",
        TRAIN_PROVIDER           = var.railkit_enabled ? "railkit-sdk" : "disabled", AWS_REGION = var.region,
        DYNAMODB_TABLE           = aws_dynamodb_table.journeys.name, COGNITO_USER_POOL_ID = aws_cognito_user_pool.travellers.id,
        COGNITO_CLIENT_ID        = aws_cognito_user_pool_client.web.id,
        SNS_USER_TOPIC_PREFIX    = "${local.prefix}:sns:${var.region}:${local.account}:${local.name}-user-",
        SNS_KMS_KEY_ARN          = aws_kms_key.notifications.arn,
        RAILKIT_SECRET_PARAMETER = "${local.parameter_prefix}/railkit-api-key"
        RAILKIT_REQUEST_BUDGET   = tostring(var.railkit_request_budget)
        RAILKIT_BUDGET_CYCLE     = var.railkit_budget_cycle
        MONITOR_INTERVAL_SECONDS = tostring(var.monitor_interval_seconds)
        GROQ_SECRET_PARAMETER    = var.assistant_enabled ? "${local.parameter_prefix}/groq-api-key" : ""
        GROQ_MODEL               = var.groq_model
      }
      content {
        name  = environment.key
        value = environment.value
      }
    }
    secret {
      name       = "SESSION_SECRET"
      value_from = local.secrets.SESSION_SECRET
    }
  }
  # Releases belong to GitHub Actions; Terraform manages infrastructure and runtime settings.
  lifecycle { ignore_changes = [primary_container[0].image] }
  depends_on = [aws_iam_role_policy.web, aws_iam_role_policy.web_execution, aws_iam_role_policy_attachment.web_infrastructure]
}
