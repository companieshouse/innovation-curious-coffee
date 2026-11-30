# Define all hardcoded local variable and local variables looked up from data resources
locals {
  stack_name                  = "dev-tools" # this must match the stack name the service deploys into ## no change
  name_prefix                 = "${local.stack_name}-${var.environment}" ## no change
  global_prefix               = "global-${var.environment}" ## nochange
  service_name                = "innovation-curious-coffee" ## updated to repo name
  service_name_test           = "innovation-curious-coffee-test" ## updated to repo name plus 'test'
  service_short_name_test     = "curious-coffee-test" ## complete guess

  stack_secrets_path          = "applications/${var.aws_profile}/${var.environment}/${local.stack_name}-stack" ## no change
  service_secrets_path        = "${local.stack_secrets_path}/innovation-curious-coffee" ## guess - updated the file path to the repo name 

  container_port              = "3000" # default node port required here until prod docker container is built allowing port change via env var
  docker_repo                 = "innovation-curious-coffee" ## this one was easy so I hope it's right
  kms_alias                   = "alias/${var.aws_profile}/environment-services-kms" ## no change and I have no idea what this is
  lb_name                     = "alb-${var.environment}-dev-tools" ## no change 

  lb_listener_rule_priority_test  = 18 ## placeholder waiting for dev to confirm 
  lb_listener_paths_test          = ["/dashboard-test","/dashboard-test/*"] ## placeholder waiting for dev to confirm
  lb_listener_rule_priority       = 19 ## placeholder waiting for dev to confirm
  lb_listener_paths               = ["/dashboard","/dashboard/*"] ## placeholder waiting for dev to confirm

  healthcheck_path            = "/dashboard/healthcheck" ## placeholder waiting for dev to confirm
  healthcheck_test_path       = "/dashboard-test/healthcheck" ## placeholder waiting for dev to confirm
  healthcheck_matcher         = "200" ## placeholder waiting for dev to confirm
  vpc_name                    = local.stack_secrets["vpc_name"] ## do we need to update the vpc name elsewhere for this to work here ?
  application_subnet_ids      = data.aws_subnets.application.ids ## no change 
  application_subnet_pattern  = local.stack_secrets["application_subnet_pattern"] ## no change 

  # Environment Files
  use_set_environment_files   = var.use_set_environment_files ## no change 

  app_environment_filename      = "innovation-curious-coffee.env" ## updated filename to the same as the repo name 
  app_environment_filename_test = "innovation-curious-coffee-test.env" ## updated filename to the same as the repo name

  # Secrets
  stack_secrets               = jsondecode(data.vault_generic_secret.stack_secrets.data_json) ## no change
  service_secrets             = jsondecode(data.vault_generic_secret.service_secrets.data_json) ## no change

  ## no changes below this line
  # GLOBAL: create a map of secret name => secret arn to pass into ecs service module
  global_secrets_arn_map = {
    for sec in data.aws_ssm_parameter.global_secret :
    trimprefix(sec.name, "/${local.global_prefix}/") => sec.arn
  }

  # GLOBAL: create a list of secret name => secret arn to pass into ecs service module
  global_secret_list = flatten([for key, value in local.global_secrets_arn_map :
    { "name" = upper(key), "valueFrom" = value }
  ])

  # SERVICE: create a map of secret name => secret arn to pass into ecs service module
  service_secrets_arn_map = {
    for sec in module.secrets.secrets :
    trimprefix(sec.name, "/${local.service_name}-${var.environment}/") => sec.arn
  }

  # SERVICE: create a list of secret name => secret arn to pass into ecs service module
  service_secret_list = flatten([for key, value in local.service_secrets_arn_map :
    { "name" = upper(key), "valueFrom" = value }
  ])

  # TASK SECRET: GLOBAL SECRET + SERVICE SECRET
  task_secrets = concat(local.global_secret_list,local.service_secret_list,[
  ])

  # GLOBAL: create a map of secret name and secret version to pass into ecs service module
  ssm_global_version_map = [
    for sec in data.aws_ssm_parameter.global_secret : {
      name = "GLOBAL_${var.ssm_version_prefix}${replace(upper(basename(sec.name)), "-", "_")}", value = sec.version
    }
  ]

  # SERVICE: create a map of secret name and secret version to pass into ecs service module
  ssm_service_version_map = [
    for sec in module.secrets.secrets : {
      name = "${replace(upper(local.service_name), "-", "_")}_${var.ssm_version_prefix}${replace(upper(basename(sec.name)), "-", "_")}", value = sec.version
    }
  ]

  # TASK ENVIRONMENT: GLOBAL SECRET Version + SERVICE SECRET Version
  task_environment = concat(local.ssm_global_version_map,local.ssm_service_version_map,[
    { "name": "NODE_PORT", "value": "${local.container_port}" }
  ])
}
