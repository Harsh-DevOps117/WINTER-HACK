output "table_name" { value = aws_dynamodb_table.journeys.name }
output "sns_topic_arn" { value = aws_sns_topic.alerts.arn }
output "ecr_repository_url" { value = aws_ecr_repository.web.repository_url }
output "web_url" { value = var.enable_web ? "https://${aws_ecs_express_gateway_service.web[0].ingress_paths[0].endpoint}" : null }
output "monitor_function" { value = aws_lambda_function.worker["monitor"].function_name }
output "failure_queue_url" { value = aws_sqs_queue.failures.url }
output "parameter_names" {
  value       = [for name in ["railkit-api-key", "session-secret"] : "${local.parameter_prefix}/${name}"]
  description = "Create these SecureString parameters outside Terraform; secret values must never enter state."
}

output "cognito_user_pool_id" { value = aws_cognito_user_pool.travellers.id }
output "cognito_client_id" { value = aws_cognito_user_pool_client.web.id }
output "traveller_topic_prefix" { value = "${local.prefix}:sns:${var.region}:${local.account}:${local.name}-user-" }

output "web_service_arn" { value = var.enable_web ? aws_ecs_express_gateway_service.web[0].service_arn : null }
output "github_deploy_role_arn" { value = aws_iam_role.github_deploy.arn }
