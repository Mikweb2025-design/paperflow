<?php

declare(strict_types=1);
/** SPDX-License-Identifier: AGPL-3.0-or-later */

namespace OCA\Paperflow\Tests\Service;

use OCA\Paperflow\Db\Store;
use OCA\Paperflow\Domain\Pattern;
use OCA\Paperflow\Domain\Rules;
use OCA\Paperflow\Service\Ai;
use OCA\Paperflow\Service\Extractor;
use OCA\Paperflow\Service\Processor;
use OCA\Paperflow\Service\Settings;
use OCA\Paperflow\Tests\TestCase;
use OCP\Files\Folder;

class OcrArchiveNameTest extends TestCase {
	private const UPLOAD = '2017_Jahresertraegnisaufstellung.pdf';
	private const IMPORT_ID = '1234567890abcdef1234567890abcdef';

	public function testOriginalPatternUsesTheUploadedNameAfterBrowserOcr(): void {
		$document = $this->processOcrUpload(self::UPLOAD, 'browser');

		$this->assertSame(self::UPLOAD, Pattern::fileName('{original}', $document, 'de', 'pdf'));
	}

	public function testOriginalFolderPatternUsesTheUploadedNameAfterServerOcr(): void {
		$document = $this->processOcrUpload(self::UPLOAD, 'server');

		$this->assertSame('Archive/2017_Jahresertraegnisaufstellung', Pattern::folder('Archive/{original}', $document, 'de'));
	}

	public function testEmptyTitleFallsBackToTheUploadedNameAfterOcr(): void {
		$document = $this->processOcrUpload(self::UPLOAD, 'browser');
		$this->assertNull($document['fields']['title']);

		$this->assertSame(self::UPLOAD, Pattern::fileName('{title}', $document, 'de', 'pdf'));
	}

	public function testOriginalPatternUsesTheImageStemAndTheArchivedPdfExtension(): void {
		$document = $this->processOcrUpload('Aufnahme.png', 'server');

		$this->assertSame('Aufnahme.pdf', Pattern::fileName('{original}', $document, 'de', 'pdf'));
	}

	public function testFilenameRulesUseTheUploadedNameAfterOcr(): void {
		$rules = [
			Rules::sanitize(['conditions' => [['field' => 'filename', 'op' => 'starts', 'value' => '2017_']],
				'actions' => [['action' => 'tag', 'value' => 'Filename prefix']]]),
			Rules::sanitize(['conditions' => [['field' => 'filename', 'op' => 'is', 'value' => self::UPLOAD]],
				'actions' => [['action' => 'tag', 'value' => 'Exact filename']]]),
		];
		$document = $this->processOcrUpload(self::UPLOAD, 'browser', $rules);

		$this->assertContains('Filename prefix', $document['tags']);
		$this->assertContains('Exact filename', $document['tags']);
	}

	private function processOcrUpload(string $uploadName, string $mode, array $rules = []): array {
		$fixture = dirname(__DIR__) . '/fixtures/ocr/';
		$extension = pathinfo($uploadName, PATHINFO_EXTENSION);
		$source = new ArchiveNameFile(41, 'Paperflow Originals/' . self::IMPORT_ID . '-' . $uploadName, $fixture . 'image.' . $extension);
		$stem = pathinfo($uploadName, PATHINFO_FILENAME);
		$candidate = new ArchiveNameFile(42, 'Paperflow/Inbox/' . $stem . '-ocr-12345678.pdf', $fixture . 'digital.pdf');
		$receipt = [
			'import' => self::IMPORT_ID,
			'originalFileId' => $source->getId(),
			'inputSha256' => hash('sha256', $source->getContent()),
			'outputSha256' => hash('sha256', $candidate->getContent()),
			'source' => $mode,
			'engine' => $mode === 'browser' ? 'tesseract.js' : 'tesseract',
			'status' => 'succeeded',
			'warnings' => [],
			'confirmed' => false,
			'reviewRequired' => false,
		];

		$document = $this->process($candidate, $source, $receipt, $rules);
		$this->assertSame($mode, $document['fields']['ocrImport']['source'] ?? null, 'the selected OCR candidate was processed');
		return $document;
	}

	public function testOriginalPatternUsesTheUploadedNameWithoutOcr(): void {
		$upload = new ArchiveNameFile(42, 'Paperflow/Inbox/' . self::UPLOAD, dirname(__DIR__) . '/fixtures/ocr/digital.pdf');
		$document = $this->process($upload);

		$this->assertNull($document['fields']['ocrImport']);
		$this->assertSame(self::UPLOAD, Pattern::fileName('{original}', $document, 'de', 'pdf'));
	}

	private function process(ArchiveNameFile $file, ?ArchiveNameFile $source = null, ?array $receipt = null, array $rules = []): array {
		ArchiveNameNextcloud::register();
		$settings = new class ($file->getId(), $receipt) extends Settings {
			public function __construct(private int $fileId, private ?array $receipt) {}
			public function get(string $uid, string $key): string {
				return match ($key) {
					'lang', 'country' => 'de',
					'autofile' => '0',
					'ocr_receipts' => json_encode($this->receipt === null ? [] : [$this->fileId => $this->receipt], JSON_THROW_ON_ERROR),
					default => self::USER_DEFAULTS[$key] ?? '',
				};
			}
			public function admin(string $key): string { return self::ADMIN_DEFAULTS[$key] ?? ''; }
		};
		$extractor = new class extends Extractor {
			public function __construct() {}
			public function extract(string $path, string $mime, string $name, bool $existingOnly = false): array {
				return ['text' => 'Jahresertraegnisaufstellung zum 31.12.2017', 'engine' => 'existing-text', 'pages' => 1,
					'words' => [], 'thumb' => null, 'searchable' => null, 'ocr' => false];
			}
		};
		$ai = new class extends Ai {
			public function __construct() {}
			public function externalEnabled(): bool { return false; }
			public function refine(string $uid, string $text): array { return []; }
		};
		$processor = new class (new ArchiveNameFolder($source), new ArchiveNameStore($rules), $settings, $extractor, $ai) extends Processor {
			public function __construct(private ArchiveNameFolder $folder, Store $store, Settings $settings, Extractor $extractor, Ai $ai) {
				// The standalone runner supplies only the dependencies used to process a single file.
				$dependencies = ['store' => $store, 'settings' => $settings, 'extractor' => $extractor,
					'ai' => $ai, 'time' => new ArchiveNameClock(), 'logger' => new ArchiveNameLogger()];
				foreach ($dependencies as $name => $dependency) {
					(new \ReflectionProperty(Processor::class, $name))->setValue($this, $dependency);
				}
			}
			public function userFolder(string $uid): Folder { return $this->folder; }
			public function present(?array $doc): ?array { return $doc; }
		};

		$document = $processor->processFile('alice', $file);
		$this->assertSame('review', $document['status'] ?? null, $document['error'] ?? 'processing should make the document ready to file');
		return $document;
	}
}

/** File and database boundaries for the standalone PHP runner. */
final class ArchiveNameNextcloud {
	public static function register(): void {
		foreach ([
			'OCP\\Files\\Node' => ArchiveNameFile::class,
			'OCP\\Files\\File' => ArchiveNameFile::class,
			'OCP\\Files\\Folder' => ArchiveNameFolder::class,
		] as $type => $fake) {
			if (!class_exists($type, false)) {
				class_alias($fake, $type);
			}
		}
	}
}

final class ArchiveNameFile {
	public function __construct(private int $id, private string $path, private string $local) {}
	public function getId(): int { return $this->id; }
	public function getPath(): string { return '/' . $this->path; }
	public function getName(): string { return basename($this->path); }
	public function getMimetype(): string { return str_ends_with($this->path, '.png') ? 'image/png' : 'application/pdf'; }
	public function getSize(): int { return filesize($this->local); }
	public function getContent(): string { return file_get_contents($this->local); }
	public function getStorage(): self { return $this; }
	public function getInternalPath(): string { return $this->path; }
	public function getLocalFile(string $path): string { return $this->local; }
}

final class ArchiveNameFolder {
	public function __construct(private ?ArchiveNameFile $source) {}
	public function getRelativePath(string $path): string { return $path; }
	public function getById(int $id): array { return $this->source?->getId() === $id ? [$this->source] : []; }
}

final class ArchiveNameClock implements \OCP\AppFramework\Utility\ITimeFactory {
	public function getTime(): int { return 1797206400; }
}

final class ArchiveNameLogger implements \Psr\Log\LoggerInterface {
	public function emergency(string|\Stringable $message, array $context = []): void {}
	public function alert(string|\Stringable $message, array $context = []): void {}
	public function critical(string|\Stringable $message, array $context = []): void {}
	public function error(string|\Stringable $message, array $context = []): void {}
	public function warning(string|\Stringable $message, array $context = []): void {}
	public function notice(string|\Stringable $message, array $context = []): void {}
	public function info(string|\Stringable $message, array $context = []): void {}
	public function debug(string|\Stringable $message, array $context = []): void {}
}

final class ArchiveNameStore extends Store {
	private ?array $document = null;

	public function __construct(private array $rules) {}
	public function byFileId(string $uid, int $fileId): ?array { return null; }
	public function insertDoc(string $uid, array $d): int {
		$this->document = ['id' => 1] + $d;
		return 1;
	}
	public function updateDoc(string $uid, int $id, array $d): void {
		$this->document = array_replace($this->document, $d);
	}
	public function getDoc(string $uid, int $id): ?array { return $this->document; }
	public function setText(string $uid, int $docId, string $text): void {}
	public function rules(string $uid): array { return $this->rules; }
	public function docs(string $uid, array $f = [], int $limit = 1000): array { return []; }
	public function memory(string $uid): ?array { return null; }
}
