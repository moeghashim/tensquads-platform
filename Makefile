verify:
	node scripts/verify.mjs
	node scripts/check-state-traces.mjs

tlc:
	node scripts/run-tlc.mjs

.PHONY: verify tlc
