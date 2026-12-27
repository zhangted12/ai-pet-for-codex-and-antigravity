from concurrent.futures import ThreadPoolExecutor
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


def _collect_all(providers):
    active = [(id_, source) for id_, source in PROVIDERS.items() if id_ in providers]
    results = {}
    if active:
        executor = ThreadPoolExecutor(max_workers=len(active))
        try:
            futures = {id_: executor.submit(source.collect) for id_, source in active}
            for id_, future in futures.items():
                results[id_] = future.result()
        except Shutdown:
            executor.shutdown(wait=False, cancel_futures=True)
            raise
        else:
            executor.shutdown(wait=True)
    return {
        id_: results[id_] if id_ in results else
        provider(id_, source.LABEL, "unavailable", "Provider disabled for this collector")
        for id_, source in PROVIDERS.items()
    }


def run(*, once, interval, output, providers):
    signal.signal(signal.SIGINT, _stop)
    signal.signal(signal.SIGTERM, _stop)
    try:
        while True:
            start = time.monotonic()
            state = _collect_all(providers)
            write_state(output, state)
            if once:
                return
            time.sleep(max(0, interval - (time.monotonic() - start)))
    except Shutdown:
        return
