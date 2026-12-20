#!/usr/bin/env python3
"""Let Terraform refresh AWS CLI login sessions without writing access keys."""
import os
from pathlib import Path
import shlex
import shutil
import subprocess
import sys
import tempfile

if len(sys.argv) < 3:
    raise SystemExit("Usage: terraform-profile.py AWS_PROFILE [terraform arguments...]")
profile = sys.argv[1]
if not profile or any(c in profile for c in "\r\n"):
    raise SystemExit("Invalid AWS profile")
original_config = os.environ.get("AWS_CONFIG_FILE", str(Path.home() / ".aws/config"))
aws = shutil.which("aws")
if not aws:
    raise SystemExit("AWS CLI is required")
# credential_process lets the SDK refresh a 15-minute session during a long apply.
# The temporary config contains a command and region only, never credentials.
command = shlex.join(["env", f"AWS_CONFIG_FILE={original_config}", aws,
                      "configure", "export-credentials", "--profile", profile,
                      "--format", "process"])
with tempfile.TemporaryDirectory(prefix="fog-terraform-auth-") as directory:
    config = Path(directory) / "config"
    config.write_text("[profile fog-terraform]\ncredential_process = " + command +
                      "\nregion = " + os.environ.get("AWS_REGION", "ap-south-1") + "\n")
    config.chmod(0o600)
    env = os.environ.copy()
    for name in ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN"]:
        env.pop(name, None)
    env.update(AWS_PROFILE="fog-terraform", AWS_CONFIG_FILE=str(config))
    raise SystemExit(subprocess.call([env.get("TERRAFORM_BIN", "terraform"), *sys.argv[2:]], env=env))
