# Runs before the `by` program of a drawing (see board.ts). A `watch` block's program sets `board` and
# calls `show` for each step; a `tap` card's sets `board`, `answers` and perhaps `state`. The build
# and the tests both run this, so what's drawn is always what the algorithm did.
import json

board, state, states, answers = {}, {}, [], []


def _text(v):
    if isinstance(v, dict):
        return {str(k): _text(x) for k, x in v.items()}
    if isinstance(v, (list, set)):
        return [_text(x) for x in (sorted(v) if isinstance(v, set) else v)]
    if isinstance(v, tuple):  # a box of a table
        return ','.join(map(str, v))
    return v if v is None else str(v)


def _state(s):
    return {k: _text(v) for k, v in s.items() if v or k in ('row', 'cells', 'side')}


def show(say, **now):
    states.append({'say': say, **_state(now)})


def made():
    drawn = board if 'graph' in board else {k: v if k == 'heads' else _text(v) for k, v in board.items()}
    r = {'board': drawn, 'state': _state(state), 'states': states, 'answers': _text(answers)}
    with open('made.json', 'w', encoding='utf-8') as f:
        json.dump(r, f, ensure_ascii=False)
