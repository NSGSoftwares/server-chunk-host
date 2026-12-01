import base64
import hashlib
import os


def make_uninstall_creds(password: str) -> dict:
    """
    Generate a matching hash+salt pair using PBKDF2 (SHA-256, 200k iterations)
    compatible with the .NET agent's Rfc2898DeriveBytes.Pbkdf2 verification.

    Usage:
        python -c "from apps.agent.utils import make_uninstall_creds; \
                   print(make_uninstall_creds('MySecret123'))"
    """
    salt = os.urandom(16)
    key = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, 200_000, 32)
    return {
        "PasswordHash": base64.b64encode(key).decode('ascii'),
        "Salt": base64.b64encode(salt).decode('ascii'),
    }