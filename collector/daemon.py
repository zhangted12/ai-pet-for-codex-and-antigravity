import signal
import time

from .providers import antigravity, codex
from .state import provider, write_state

PROVIDERS = {source.ID: source for source in (codex, antigravity)}


class Shutdown(Exception):
    pass


def _stop(_signum, _frame):
    signal.signal(signal.SIGINT, signal.SIG_IGN)
    signal.signal(signal.SIGTERM, signal.SIG_IGN)
    raise Shutdown


def run(*, once, interval, output, providers):
    signal.signal(signal.SIGINT, _stop)
    signal.signal(signal.SIGTERM, _stop)
    try:
        while True:
            start = time.monotonic()
            state = {
                id_: source.collect() if id_ in providers else
                provider(id_, source.LABEL, "unavailable", "Provider disabled for this collector")
                for id_, source in PROVIDERS.items()
            }
            write_state(output, state)
            if once:
                return
            time.sleep(max(0, interval - (time.monotonic() - start)))
    except Shutdown:
        return
