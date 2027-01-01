"""Best-effort masking of secrets. It reduces exposure, it does not guarantee it."""
import re

MASK = "[REDACTED]"
# A whole quoted value (quotes may be escaped, as in JSON inside JSON), or one bare word.
_VALUE = r"(?:(?P<quote>\\*[\"']).+?(?P=quote)|(?!\\*[\"']?\[REDACTED\])\\*[\"']?(?:(?:bearer|basic)\s+)?[^\s\"'\\,;}]+)"
_KEY = (r"(?:(?:token(?![_-](?:count|usage|limit|budget|window|type))|secret|password|passwd|authorization|(?:api|access|private)[_-]?key)(?:[_-]\w+)*"
        r"|(?<=_)pass(?![a-z])|\bpass(?==))")
_PATTERNS = [
    (re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?(?:-----END [A-Z ]*PRIVATE KEY-----|\Z)", re.S), MASK),
    (re.compile(r"(?i)\b(bearer|basic)\s+[\w.~+/=-]{8,}"), r"\1 " + MASK),
    (re.compile(r"(?i)(" + _KEY + r"[\"'\\]*\s*[:=]\s*)" + _VALUE), r"\1" + MASK),
    (re.compile(r"(?i)(--(?:[\w-]+-)?(?:token|secret|password|passwd|api-key)\s+)" + _VALUE), r"\1" + MASK),
    # Without a sign in between, only a word that looks like a secret: "password reset" stays.
    (re.compile(r"(?i)\b((?:token|secret|password|passwd)\s+)(?=\S*\d)[^\s\"'\[]{6,}"), r"\1" + MASK),
    (re.compile(r"(\b(?:curl|wget)\b[^|;&\n]*?\s(?:-u|--user)[ =]?[\"']?[^\s:\"']*:)[^\s\"']+"), r"\1" + MASK),
    (re.compile(r"://[^/\s:@]*:[^/\s@]+@"), "://" + MASK + "@"),
    (re.compile(r"\b(?:glpat-|gh[pousr]_|github_pat_|sk-|xox[baprs]-|AKIA)[\w-]{8,}"), MASK),
    (re.compile(r"\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]*"), MASK),
]


def redact(text):
    text = str(text or "")
    for pattern, replacement in _PATTERNS:
        text = pattern.sub(replacement, text)
    return text
