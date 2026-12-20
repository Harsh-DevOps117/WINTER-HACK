terraform {
  required_version = ">= 1.10, < 2.0"
  required_providers {
    aws     = { source = "hashicorp/aws", version = "~> 6.75" }
    archive = { source = "hashicorp/archive", version = "~> 2.7" }
  }
}
provider "aws" {
  region              = var.region
  allowed_account_ids = var.expected_account_id == null ? null : [var.expected_account_id]
  default_tags {
    tags = { Project = "Fog Mode", Environment = var.environment, ManagedBy = "Terraform" }
  }
}
data "aws_caller_identity" "current" {}
data "aws_partition" "current" {}
locals {
  name             = "fog-mode-${var.environment}"
  account          = data.aws_caller_identity.current.account_id
  prefix           = "arn:${data.aws_partition.current.partition}"
  parameter_prefix = "/fog-mode/${var.environment}"
  secrets = {
    RAILKIT_API_KEY = "${local.prefix}:ssm:${var.region}:${local.account}:parameter${local.parameter_prefix}/railkit-api-key"
    SESSION_SECRET  = "${local.prefix}:ssm:${var.region}:${local.account}:parameter${local.parameter_prefix}/session-secret"
    GROQ_API_KEY    = "${local.prefix}:ssm:${var.region}:${local.account}:parameter${local.parameter_prefix}/groq-api-key"
  }
}
