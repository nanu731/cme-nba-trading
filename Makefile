PYTHON ?= python3

.PHONY: test verify

test:
	$(PYTHON) -m unittest
	node --test test_*.mjs

verify: test
	$(PYTHON) reproduce.py
