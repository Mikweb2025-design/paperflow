<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */
namespace OCA\Paperflow\Service;

use Smalot\PdfParser\Config;
use Smalot\PdfParser\Parser;
use Smalot\PdfParser\RawData\RawDataParser;

/** Recognise image streams with an omitted optional /Type before decoding. */
final class PdfImageParser extends Parser {
	public function __construct(array $options, Config $config) {
		parent::__construct($options, $config);
		$this->rawDataParser = new class($options, $config) extends RawDataParser {
			protected function getRawObject(string $pdfData, int $offset = 0, ?array $headerDic = null, int $depth = 0): array {
				$start = $offset + strspn($pdfData, "\x00\x09\x0a\x0c\x0d\x20", $offset);
				if ($headerDic !== null && substr($pdfData, $start, 6) === 'stream') {
					$names = [];
					foreach ($headerDic as $index => $item) {
						if (is_array($item) && ($item[0] ?? null) === '/' && isset($headerDic[$index + 1][0]) && $headerDic[$index + 1][0] === '/') {
							$names[$item[1]] = $headerDic[$index + 1][1];
						}
					}
					if (($names['Subtype'] ?? '') === 'Image' && !isset($names['Type'])) {
						$headerDic[] = ['/', 'Type', 0];
						$headerDic[] = ['/', 'XObject', 0];
					}
				}
				return parent::getRawObject($pdfData, $offset, $headerDic, $depth);
			}
		};
	}
}
