PYTHON ?= python3

.PHONY: test verify

test:
	PYTHONPATH=src $(PYTHON) -m unittest discover -s tests/python
	node --test tests/node/test_*.mjs

verify: test
	$(PYTHON) src/reproduce.py
	node scripts/market_replay.mjs
	$(PYTHON) src/blend_study.py
	$(PYTHON) src/matchup_study.py
	$(PYTHON) src/optimized_study.py
