variable "region" {
  type    = string
  default = "ap-south-1"
}
variable "environment" {
  type    = string
  default = "dev"
  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,15}$", var.environment))
    error_message = "Use 2–16 lowercase letters, numbers or hyphens, starting with a letter."
  }
}
variable "alert_email" {
  type        = string
  default     = ""
  description = "Optional operations email for CloudWatch alarms only. Travellers opt in using their own verified accounts."
  validation {
    condition     = var.alert_email == "" || can(regex("^[^@ ]+@[^@ ]+\\.[^@ ]+$", var.alert_email))
    error_message = "Supply a valid email address, or leave blank to create no subscription."
  }
}
variable "monitoring_enabled" {
  type        = bool
  default     = false
  description = "Enable only after configuring the RailKit SecureString, usage permissions, and SDK access. Each traveller separately verifies and confirms their email."
}
variable "enable_web" {
  type        = bool
  default     = false
  description = "Enable after pushing the production Next.js image to the ECR repository."
}
variable "web_image_tag" {
  type        = string
  default     = "v1"
  description = "Immutable image tag already present in the ECR repository."
}
variable "protect_data" {
  type        = bool
  default     = true
  description = "Enable DynamoDB deletion protection. Disable explicitly before intentional destruction."
}
variable "cognito_ses_source_arn" {
  type        = string
  default     = null
  description = "Optional verified SES identity ARN for Cognito signup and recovery emails. Configure for production volumes; the default Cognito sender is quota-limited."
}

variable "expected_account_id" {
  type        = string
  default     = null
  description = "Optional AWS account ID guard. Set this before deployment to prevent using a different browser/CLI account."
  validation {
    condition     = var.expected_account_id == null || can(regex("^[0-9]{12}$", var.expected_account_id))
    error_message = "The expected AWS account ID must contain exactly 12 digits."
  }
}

variable "railkit_enabled" {
  type        = bool
  default     = false
  description = "Enable SDK-backed web search after storing and verifying the RailKit key."
}
variable "railkit_request_budget" {
  type    = number
  default = 5000
  validation {
    condition     = floor(var.railkit_request_budget) == var.railkit_request_budget && var.railkit_request_budget > 0 && var.railkit_request_budget <= 100000
    error_message = "Use a whole-number request budget from 1 to 100000."
  }
}
variable "railkit_budget_cycle" {
  type        = string
  default     = "initial"
  description = "Billing-cycle identifier. Change only after the provider actually renews the allowance; never automatically reset at calendar month boundaries."
  validation {
    condition     = can(regex("^[a-zA-Z0-9_-]{1,64}$", var.railkit_budget_cycle))
    error_message = "Use 1-64 letters, numbers, underscores or hyphens."
  }
}
variable "monitor_interval_seconds" {
  type    = number
  default = 300
  validation {
    condition     = contains([60, 120, 180, 300, 600, 900, 1800], var.monitor_interval_seconds)
    error_message = "Choose a supported polling interval in seconds."
  }
}
variable "assistant_enabled" {
  type        = bool
  default     = true
  description = "Let the web app read the Groq API key from SSM at <parameter prefix>/groq-api-key for the AI assistant."
}
variable "groq_model" {
  type    = string
  default = "openai/gpt-oss-120b"
  validation {
    condition     = can(regex("^[a-z0-9./_-]{3,80}$", var.groq_model))
    error_message = "Use a Groq model ID such as openai/gpt-oss-120b."
  }
}
