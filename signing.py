"""分享用的圖片網址：帶到期時間和簽章，過期或被改過就打不開。"""
import hashlib
import hmac
import time

UPLOAD_LINK_TTL = 3600  # 秒：複製出去的網址一小時後失效


def _digest(secret, filename, exp):
    return hmac.new(secret.encode(), f"{filename}|{exp}".encode(), hashlib.sha256).hexdigest()


def make_upload_signature(secret, filename, exp):
    return _digest(secret, filename, int(exp))


def upload_link_is_valid(secret, filename, exp_text, sig, now=None):
    if not exp_text or not sig:
        return False
    try:
        exp = int(exp_text)
    except ValueError:
        return False
    now = time.time() if now is None else now
    if now > exp:
        return False
    return hmac.compare_digest(_digest(secret, filename, exp), sig)
