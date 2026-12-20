#!/usr/bin/env python3
"""Write deployment secrets through a local AWS CLI profile, without putting values in argv or Terraform state."""
import argparse
import getpass
import json
import os
import secrets
import subprocess
import tempfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--profile', required=True)
parser.add_argument('--region', default='ap-south-1')
parser.add_argument('--environment', default='dev')
args = parser.parse_args()
if not __import__('re').fullmatch(r'[a-z][a-z0-9-]{1,15}', args.environment):
    parser.error('Invalid environment name')
api_key = getpass.getpass('RailKit API key (paid REST plan): ').strip()
if not api_key:
    raise SystemExit('Missing API key.')
values = {'railkit-api-key': api_key, 'session-secret': secrets.token_urlsafe(48)}
for name, value in values.items():
    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False) as handle:
        os.chmod(handle.name, 0o600)
        json.dump({'Name': f'/fog-mode/{args.environment}/{name}', 'Value': value, 'Type': 'SecureString', 'Overwrite': True}, handle)
        path = handle.name
    try:
        subprocess.run(['aws', '--profile', args.profile, '--region', args.region, 'ssm', 'put-parameter', '--cli-input-json', f'file://{path}', '--no-cli-pager'], check=True)
    finally:
        os.unlink(path)
print('Stored SecureString parameters. Restart App Runner and Lambda after rotating secrets. Session secret rotation signs out existing sessions.')
