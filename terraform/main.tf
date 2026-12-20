resource "aws_dynamodb_table" "journeys" {
  name                        = local.name
  billing_mode                = "PAY_PER_REQUEST"
  hash_key                    = "pk"
  range_key                   = "sk"
  deletion_protection_enabled = var.protect_data
  stream_enabled              = true
  stream_view_type            = "NEW_IMAGE"
  attribute {
    name = "pk"
    type = "S"
  }
  attribute {
    name = "sk"
    type = "S"
  }
  attribute {
    name = "duePk"
    type = "S"
  }
  attribute {
    name = "dueAt"
    type = "N"
  }
  global_secondary_index {
    name = "due"
    key_schema {
      attribute_name = "duePk"
      key_type       = "HASH"
    }
    key_schema {
      attribute_name = "dueAt"
      key_type       = "RANGE"
    }
    projection_type = "ALL"
  }
  attribute {
    name = "adminPk"
    type = "S"
  }
  attribute {
    name = "adminAt"
    type = "S"
  }
  global_secondary_index {
    name = "admin"
    key_schema {
      attribute_name = "adminPk"
      key_type       = "HASH"
    }
    key_schema {
      attribute_name = "adminAt"
      key_type       = "RANGE"
    }
    projection_type = "ALL"
  }
  ttl {
    attribute_name = "expiresAt"
    enabled        = true
  }
  point_in_time_recovery { enabled = true }
  server_side_encryption { enabled = true }
}
resource "aws_kms_key" "notifications" {
  description             = "Fog Mode SNS notification encryption"
  enable_key_rotation     = true
  deletion_window_in_days = 7
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    { Sid = "AccountPermissions", Effect = "Allow", Principal = { AWS = "${local.prefix}:iam::${local.account}:root" }, Action = "kms:*", Resource = "*" },
    { Sid = "CloudWatchAlarms", Effect = "Allow", Principal = { Service = "cloudwatch.amazonaws.com" }, Action = ["kms:Decrypt", "kms:GenerateDataKey*"], Resource = "*", Condition = { StringEquals = { "aws:SourceAccount" = local.account } } }
  ] })
}
resource "aws_sns_topic" "alerts" {
  name              = "${local.name}-operations"
  kms_master_key_id = aws_kms_key.notifications.arn
}
resource "aws_sns_topic_policy" "alerts" {
  arn = aws_sns_topic.alerts.arn
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    { Sid = "AccountAccess", Effect = "Allow", Principal = { AWS = "${local.prefix}:iam::${local.account}:root" }, Action = "SNS:Publish", Resource = aws_sns_topic.alerts.arn },
    { Sid = "CloudWatchAlarms", Effect = "Allow", Principal = { Service = "cloudwatch.amazonaws.com" }, Action = "SNS:Publish", Resource = aws_sns_topic.alerts.arn, Condition = { StringEquals = { "aws:SourceAccount" = local.account } } }
  ] })
}
resource "aws_sns_topic_subscription" "email" {
  count     = var.alert_email == "" ? 0 : 1
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}
resource "aws_sqs_queue" "failures" {
  name                      = "${local.name}-failures"
  message_retention_seconds = 1209600
  sqs_managed_sse_enabled   = true
}
resource "aws_cloudwatch_log_group" "lambda" {
  for_each          = toset(["monitor", "notify"])
  name              = "/aws/lambda/${local.name}-${each.key}"
  retention_in_days = 14
}
data "archive_file" "worker" {
  for_each    = toset(["monitor", "notify"])
  type        = "zip"
  source_dir  = "${path.module}/../dist/lambda/${each.key}"
  output_path = "${path.module}/../dist/${each.key}.zip"
}
resource "aws_iam_role" "worker" {
  for_each           = toset(["monitor", "notify"])
  name               = "${local.name}-${each.key}"
  assume_role_policy = jsonencode({ Version = "2012-10-17", Statement = [{ Effect = "Allow", Principal = { Service = "lambda.amazonaws.com" }, Action = "sts:AssumeRole" }] })
}
resource "aws_iam_role_policy" "monitor" {
  role = aws_iam_role.worker["monitor"].id
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    { Effect = "Allow", Action = ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:UpdateItem", "dynamodb:PutItem"], Resource = [aws_dynamodb_table.journeys.arn, "${aws_dynamodb_table.journeys.arn}/index/due"] },
    { Effect = "Allow", Action = ["ssm:GetParameter"], Resource = local.secrets.RAILKIT_API_KEY },
    { Effect = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents"], Resource = "${aws_cloudwatch_log_group.lambda["monitor"].arn}:*" }
  ] })
}
resource "aws_iam_role_policy" "notify" {
  role = aws_iam_role.worker["notify"].id
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    { Effect = "Allow", Action = ["dynamodb:DescribeStream", "dynamodb:GetRecords", "dynamodb:GetShardIterator"], Resource = aws_dynamodb_table.journeys.stream_arn },
    { Effect = "Allow", Action = ["dynamodb:ListStreams"], Resource = "*" },
    { Effect = "Allow", Action = ["dynamodb:GetItem", "dynamodb:UpdateItem"], Resource = aws_dynamodb_table.journeys.arn },
    { Effect = "Allow", Action = ["sns:Publish", "sns:GetSubscriptionAttributes", "sns:ListSubscriptionsByTopic"], Resource = ["${local.prefix}:sns:${var.region}:${local.account}:${local.name}-user-*"] },
    { Effect = "Allow", Action = ["kms:Decrypt", "kms:GenerateDataKey"], Resource = aws_kms_key.notifications.arn },
    { Effect = "Allow", Action = ["sqs:SendMessage"], Resource = aws_sqs_queue.failures.arn },
    { Effect = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents"], Resource = "${aws_cloudwatch_log_group.lambda["notify"].arn}:*" }
  ] })
}
resource "aws_lambda_function" "worker" {
  for_each                       = toset(["monitor", "notify"])
  function_name                  = "${local.name}-${each.key}"
  role                           = aws_iam_role.worker[each.key].arn
  handler                        = "${each.key}.handler"
  runtime                        = "nodejs22.x"
  filename                       = data.archive_file.worker[each.key].output_path
  source_code_hash               = data.archive_file.worker[each.key].output_base64sha256
  timeout                        = each.key == "monitor" ? 150 : 30
  memory_size                    = 256
  reserved_concurrent_executions = -1
  environment {
    variables = {
      DATA_MODE                = "aws"
      TRAIN_PROVIDER           = "railkit-sdk"
      DYNAMODB_TABLE           = aws_dynamodb_table.journeys.name
      RAILKIT_SECRET_PARAMETER = "${local.parameter_prefix}/railkit-api-key"
      RAILKIT_REQUEST_BUDGET   = tostring(var.railkit_request_budget)
      RAILKIT_BUDGET_CYCLE     = var.railkit_budget_cycle
      MONITOR_INTERVAL_SECONDS = tostring(var.monitor_interval_seconds)
      SNS_USER_TOPIC_PREFIX    = "${local.prefix}:sns:${var.region}:${local.account}:${local.name}-user-"
      NODE_OPTIONS             = "--enable-source-maps"
    }
  }
  depends_on = [aws_iam_role_policy.monitor, aws_iam_role_policy.notify]
}
resource "aws_lambda_event_source_mapping" "alerts" {
  event_source_arn               = aws_dynamodb_table.journeys.stream_arn
  function_name                  = aws_lambda_function.worker["notify"].arn
  starting_position              = "TRIM_HORIZON"
  batch_size                     = 10
  maximum_retry_attempts         = 3
  maximum_record_age_in_seconds  = 3600
  bisect_batch_on_function_error = true
  function_response_types        = ["ReportBatchItemFailures"]
  destination_config {
    on_failure { destination_arn = aws_sqs_queue.failures.arn }
  }
  filter_criteria {
    filter { pattern = jsonencode({ eventName = ["INSERT"], dynamodb = { NewImage = { kind = { S = ["alert"] } } } }) }
  }
  depends_on = [aws_iam_role_policy.notify]
}
resource "aws_scheduler_schedule_group" "monitor" { name = local.name }
resource "aws_iam_role" "scheduler" {
  name               = "${local.name}-scheduler"
  assume_role_policy = jsonencode({ Version = "2012-10-17", Statement = [{ Effect = "Allow", Principal = { Service = "scheduler.amazonaws.com" }, Action = "sts:AssumeRole", Condition = { StringEquals = { "aws:SourceAccount" = local.account }, ArnEquals = { "aws:SourceArn" = aws_scheduler_schedule_group.monitor.arn } } }] })
}
resource "aws_iam_role_policy" "scheduler" {
  role = aws_iam_role.scheduler.id
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    { Effect = "Allow", Action = "lambda:InvokeFunction", Resource = "${local.prefix}:lambda:${var.region}:${local.account}:function:${local.name}-monitor" },
    { Effect = "Allow", Action = "sqs:SendMessage", Resource = aws_sqs_queue.failures.arn }
  ] })
}
resource "aws_scheduler_schedule" "monitor" {
  name                = "${local.name}-minute"
  group_name          = aws_scheduler_schedule_group.monitor.name
  state               = var.monitoring_enabled ? "ENABLED" : "DISABLED"
  schedule_expression = var.monitor_interval_seconds == 60 ? "rate(1 minute)" : "rate(${var.monitor_interval_seconds / 60} minutes)"
  flexible_time_window { mode = "OFF" }
  target {
    arn      = aws_lambda_function.worker["monitor"].arn
    role_arn = aws_iam_role.scheduler.arn
    input    = jsonencode({ source = "fog-mode.scheduler" })
    dead_letter_config { arn = aws_sqs_queue.failures.arn }
    retry_policy {
      maximum_event_age_in_seconds = 300
      maximum_retry_attempts       = 2
    }
  }
  depends_on = [aws_iam_role_policy.scheduler]
}
resource "aws_lambda_function_event_invoke_config" "monitor" {
  function_name                = aws_lambda_function.worker["monitor"].function_name
  maximum_event_age_in_seconds = 300
  maximum_retry_attempts       = 1
  destination_config {
    on_failure { destination = aws_sqs_queue.failures.arn }
  }
  depends_on = [aws_iam_role_policy.monitor_failures]
}
resource "aws_iam_role_policy" "monitor_failures" {
  role   = aws_iam_role.worker["monitor"].id
  policy = jsonencode({ Version = "2012-10-17", Statement = [{ Effect = "Allow", Action = "sqs:SendMessage", Resource = aws_sqs_queue.failures.arn }] })
}
resource "aws_cloudwatch_metric_alarm" "worker_errors" {
  for_each            = toset(["monitor", "notify"])
  alarm_name          = "${local.name}-${each.key}-errors"
  namespace           = "AWS/Lambda"
  metric_name         = "Errors"
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  dimensions          = { FunctionName = aws_lambda_function.worker[each.key].function_name }
  alarm_actions       = [aws_sns_topic.alerts.arn]
}
resource "aws_cloudwatch_metric_alarm" "failure_queue" {
  alarm_name          = "${local.name}-failed-deliveries"
  namespace           = "AWS/SQS"
  metric_name         = "ApproximateNumberOfMessagesVisible"
  statistic           = "Maximum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  dimensions          = { QueueName = aws_sqs_queue.failures.name }
  alarm_actions       = [aws_sns_topic.alerts.arn]
}
