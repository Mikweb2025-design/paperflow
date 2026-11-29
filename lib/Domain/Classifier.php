<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Domain;

/**
 * Small multinomial naive Bayes per user (one model for the type, one for the correspondent).
 * It learns from the documents the user confirmed or corrected. Each label keeps at most MAX_VOCAB tokens
 * (the rarest are pruned), so the JSON stays small. Serialisable with toArray()/fromArray().
 */
final class Classifier {
	public const MAX_VOCAB = 600;
	public const MAX_TOKENS_PER_DOC = 400;

	/** @var array<string,array{docs:int,total:int,tokens:array<string,int>}> */
	private array $labels = [];

	public static function fromArray(?array $a): self {
		$c = new self();
		foreach (($a['labels'] ?? []) as $label => $l) {
			if (is_array($l) && isset($l['tokens']) && is_array($l['tokens'])) {
				$c->labels[(string)$label] = ['docs' => (int)($l['docs'] ?? 0), 'total' => (int)($l['total'] ?? 0), 'tokens' => array_map('intval', $l['tokens'])];
			}
		}
		return $c;
	}

	public function toArray(): array {
		return ['v' => 1, 'labels' => $this->labels];
	}

	/** @param list<string> $tokens */
	public function train(array $tokens, string $label, int $sign = 1): void {
		if ($label === '') {
			return;
		}
		$tokens = array_slice($tokens, 0, self::MAX_TOKENS_PER_DOC);
		$l = $this->labels[$label] ?? ['docs' => 0, 'total' => 0, 'tokens' => []];
		$l['docs'] = max(0, $l['docs'] + $sign);
		foreach (array_count_values($tokens) as $tok => $n) {
			$n = min($n, 5); // one repeated word must not dominate
			$cur = ($l['tokens'][$tok] ?? 0) + $sign * $n;
			if ($cur <= 0) {
				unset($l['tokens'][$tok]);
			} else {
				$l['tokens'][$tok] = $cur;
			}
		}
		$l['total'] = array_sum($l['tokens']);
		if (count($l['tokens']) > self::MAX_VOCAB) {
			arsort($l['tokens']);
			$l['tokens'] = array_slice($l['tokens'], 0, self::MAX_VOCAB, true);
			$l['total'] = array_sum($l['tokens']);
		}
		if ($l['docs'] === 0 && $l['tokens'] === []) {
			unset($this->labels[$label]);
		} else {
			$this->labels[$label] = $l;
		}
	}

	public function untrain(array $tokens, string $label): void {
		if (isset($this->labels[$label])) {
			$this->train($tokens, $label, -1);
		}
	}

	public function docs(): int {
		return array_sum(array_column($this->labels, 'docs'));
	}

	/** @return list<string> */
	public function labels(): array {
		return array_keys($this->labels);
	}

	/**
	 * posterior over the known labels (softmax of the log likelihoods), empty without training
	 * @return array<string,float>
	 */
	public function predict(array $tokens): array {
		if ($this->labels === []) {
			return [];
		}
		$tokens = array_slice($tokens, 0, self::MAX_TOKENS_PER_DOC);
		$vocab = [];
		foreach ($this->labels as $l) {
			$vocab += $l['tokens'];
		}
		$v = max(1, count($vocab));
		$docs = max(1, $this->docs());
		$known = array_values(array_filter(array_unique($tokens), fn ($t) => isset($vocab[$t])));
		$counts = array_count_values($tokens);
		$logs = [];
		foreach ($this->labels as $name => $l) {
			$lp = log(($l['docs'] + 1) / ($docs + count($this->labels)));
			foreach ($known as $t) {
				$lp += min(3, $counts[$t]) * log((($l['tokens'][$t] ?? 0) + 1) / ($l['total'] + $v));
			}
			$logs[$name] = $lp;
		}
		// temperature: documents have hundreds of tokens, raw NB posteriors are always ~1.0
		$max = max($logs);
		$temp = max(1.0, count($known) / 8);
		$sum = 0.0;
		$p = [];
		foreach ($logs as $k => $lp) {
			$p[$k] = exp(($lp - $max) / $temp);
			$sum += $p[$k];
		}
		foreach ($p as $k => $x) {
			$p[$k] = $x / $sum;
		}
		arsort($p);
		return $p;
	}

	/** @return array{label:string,p:float}|null */
	public function best(array $tokens): ?array {
		$p = $this->predict($tokens);
		if ($p === []) {
			return null;
		}
		$k = array_key_first($p);
		return ['label' => (string)$k, 'p' => $p[$k]];
	}
}
