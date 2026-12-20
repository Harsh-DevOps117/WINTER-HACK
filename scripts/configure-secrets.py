#!/usr/bin/env python3
"""Store the RailKit SDK key in SSM using a hidden local prompt."""
import argparse
import getpass
import json
import os
import re
import secrets
import subprocess
import sys
import tempfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--profile', required=True)
parser.add_argument('--region', default='ap-south-1')
parser.add_argument('--environment', default='dev')
parser.add_argument('--expected-account-id', required=True)
parser.add_argument('--rotate-session-secret', action='store_true',
                    help='Also rotate the web signing secret; signs out existing sessions after restart.')
args = parser.parse_args()
if not re.fullmatch(r'[a-z][a-z0-9-]{1,15}', args.environment):
    parser.error('Invalid environment name')
if not re.fullmatch(r'\d{12}', args.expected_account_id):
    parser.error('Invalid expected account ID')
if not sys.stdin.isatty():
    raise SystemExit('Run in an interactive terminal so the API key can be entered without echo.')
base = ['aws', '--profile', args.profile, '--region', args.region, '--no-cli-pager']
identity = json.loads(subprocess.check_output(base + ['sts', 'get-caller-identity', '--output', 'json'], text=True))
if identity['Account'] != args.expected_account_id:
    raise SystemExit('AWS profile points to a different account. No secrets were changed.')
api_key = getpass.getpass('RailKit SDK API key (input hidden): ').strip()
if not api_key or len(api_key) < 16:
    raise SystemExit('Missing or invalid API key.')
values = {'railkit-api-key': api_key}
if args.rotate_session_secret:
    values['session-secret'] = secrets.token_urlsafe(48)
for name, value in values.items():
    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False) as handle:
        os.chmod(handle.name, 0o600)
        json.dump({'Name': f'/fog-mode/{args.environment}/{name}', 'Value': value,
                   'Type': 'SecureString', 'Overwrite': True}, handle)
        path = handle.name
    try:
        subprocess.run(base + ['ssm', 'put-parameter', '--cli-input-json', f'file://{path}', '--output', 'json'], check=True)
    finally:
        os.unlink(path)
print('RailKit SDK key stored in SSM. The existing web session secret was preserved.' if not args.rotate_session_secret
      else 'Secrets rotated. Restart services to load the new web signing secret.')
