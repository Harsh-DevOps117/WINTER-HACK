variables {
  railkit_enabled    = false
  enable_web         = false
  monitoring_enabled = false
  alert_email        = ""
}
override_resource {
  target          = aws_iam_openid_connect_provider.github
  override_during = plan
  values          = { arn = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com" }
}
mock_provider "aws" {
  mock_data "aws_caller_identity" { defaults = { account_id = "123456789012", arn = "arn:aws:iam::123456789012:user/test", user_id = "test" } }
  mock_data "aws_partition" { defaults = { partition = "aws" } }
}
mock_provider "archive" {}
run "safe_defaults" {
  command = plan
  assert {
    condition     = jsondecode(aws_iam_role.github_deploy.assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:sub"] == "repo:Harsh-DevOps117@217444297/WINTER-HACK@1504458743:ref:refs/heads/main"
    error_message = "Deploy trust must match this repository's immutable OIDC subject and main branch exactly."
  }
  assert {
    condition     = aws_scheduler_schedule.monitor.state == "DISABLED"
    error_message = "Monitoring must be explicitly enabled."
  }
  assert {
    condition     = aws_dynamodb_table.journeys.deletion_protection_enabled && aws_cognito_user_pool.travellers.deletion_protection == "ACTIVE"
    error_message = "Journey and identity data must be protected from accidental deletion."
  }
  assert {
    condition     = length(aws_ecs_express_gateway_service.web) == 0 && length(aws_sns_topic_subscription.email) == 0
    error_message = "Default configuration must not launch a web instance or configure a shared customer recipient."
  }
  assert {
    condition     = aws_dynamodb_table.journeys.stream_view_type == "NEW_IMAGE" && aws_cognito_user_group.admins.name == "admins"
    error_message = "Durable notifications and a separately assigned admin group are required."
  }
  assert {
    condition     = aws_cognito_user_pool_client.web.prevent_user_existence_errors == "ENABLED" && aws_cognito_user_pool_client.web.generate_secret == false
    error_message = "The app must use the configured public Cognito client with enumeration protection."
  }
}
run "user_delivery_does_not_require_an_operator_email" {
  command = plan
  variables { monitoring_enabled = true }
  assert {
    condition     = aws_scheduler_schedule.monitor.state == "ENABLED" && length(aws_sns_topic_subscription.email) == 0
    error_message = "Travellers subscribe independently; operator email must not gate customer monitoring."
  }
  assert {
    condition     = strcontains(aws_lambda_function.worker["notify"].environment[0].variables["SNS_USER_TOPIC_PREFIX"], "fog-mode-dev-user-") && !contains(keys(aws_lambda_function.worker["notify"].environment[0].variables), "SNS_TOPIC_ARN")
    error_message = "The notification worker must have an isolated user topic prefix, with no global recipient fallback."
  }
}
run "web_and_operations_configuration" {
  command = plan
  variables {
    enable_web         = true
    alert_email        = "operator@example.com"
    monitoring_enabled = true
  }
  assert {
    condition     = length(aws_ecs_express_gateway_service.web) == 1 && length(aws_sns_topic_subscription.email) == 1 && endswith(aws_sns_topic.alerts.name, "-operations")
    error_message = "Optional operator email must receive infrastructure alarms on the operations topic only."
  }
}
run "sdk_search_can_be_enabled_before_monitoring" {
  command = plan
  variables {
    enable_web         = true
    railkit_enabled    = true
    monitoring_enabled = false
  }
  assert {
    condition     = aws_scheduler_schedule.monitor.state == "DISABLED" && one([for v in aws_ecs_express_gateway_service.web[0].primary_container[0].environment : v.value if v.name == "TRAIN_PROVIDER"]) == "railkit-sdk"
    error_message = "SDK search and scheduled customer delivery must have independent activation flags."
  }
  assert {
    condition     = one([for v in aws_ecs_express_gateway_service.web[0].primary_container[0].environment : v.value if v.name == "RAILKIT_REQUEST_BUDGET"]) == "5000"
    error_message = "All web tasks must share the configured provider request budget."
  }
}
