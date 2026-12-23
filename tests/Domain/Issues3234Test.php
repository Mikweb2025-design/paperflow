<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Paperflow\Tests\Domain;

use OCA\Paperflow\Mail\Rules;
use OCA\Paperflow\Tests\TestCase;

class Issues3234Test extends TestCase {
	private function mail(string $subject): array {
		return ['subject' => $subject, 'from' => ['email' => 'a@b.de', 'domain' => 'b.de'], 'dateIso' => '2026-12-20'];
	}

	public function testSubjectFilterKeepsOnlyMatchingMails(): void {
		$rules = ['mode' => Rules::MODE_ANY, 'subjectFilter' => ' Rechnung, Quittung ;Konto Auszug'];
		$pdf = ['attachments' => [['mime' => 'application/pdf', 'size' => 100]]];
		$this->assertSame('import', Rules::verdict($this->mail('Ihre RECHNUNG Nr. 7'), $rules, $pdf)['verdict']);
		$this->assertSame('import', Rules::verdict($this->mail('konto auszug 11/2026'), $rules, $pdf)['verdict']);
		$this->assertSame('subject', Rules::verdict($this->mail('Newsletter'), $rules, $pdf)['reason']);
		$this->assertSame('import', Rules::verdict($this->mail('Newsletter'), ['mode' => Rules::MODE_ANY, 'subjectFilter' => ' , '], $pdf)['verdict']);
		// the header-only pre-check has no decoded subject yet and must not reject on it
		$this->assertSame('import', Rules::verdict(['from' => ['email' => 'a@b.de']], $rules, $pdf)['verdict']);
	}

	public function testImageAttachmentsCanBeIgnored(): void {
		$atts = ['attachments' => [['mime' => 'image/png', 'size' => 100], ['mime' => 'application/pdf', 'size' => 100], ['mime' => 'image/jpeg', 'size' => 100]]];
		$this->assertSame(3, Rules::verdict($this->mail('x'), ['mode' => Rules::MODE_ANY], $atts)['docs']);
		$v = Rules::verdict($this->mail('x'), ['mode' => Rules::MODE_ANY, 'skipImages' => true], $atts);
		$this->assertSame(1, $v['docs']);
		$this->assertSame(2, $v['skipped']);
		$only = Rules::verdict($this->mail('x'), ['mode' => Rules::MODE_ANY, 'skipImages' => true], ['attachments' => [['mime' => 'image/jpeg', 'size' => 100]]]);
		$this->assertSame('image', $only['reason']);
	}

	/** a mail without Message-ID is "NIL" on the wire: that must not become one shared ID for all of them */
	public function testImapNilIsNoValue(): void {
		$str = new \ReflectionMethod(\OCA\Paperflow\Mail\ImapClient::class, 'str');
		$this->assertSame(null, $str->invoke(null, 'NIL'));
		$this->assertSame('NIL', $str->invoke(null, ['q' => 'NIL']));
		$this->assertSame(null, Rules::messageIdKey($str->invoke(null, 'NIL')));
	}

	/** issue #33: the browser follows these links without a request token, so the route must be exempt */
	public function testDownloadLinksNeedNoCsrfToken(): void {
		$root = dirname(__DIR__, 2);
		$routes = require $root . '/appinfo/routes.php';
		$urls = ['/api/asn/labels', '/api/separator', '/api/tax/{year}/package', '/api/cases/{id}/dossier/{kind}', '/api/doc/{id}/thumb'];
		foreach ($urls as $url) {
			$route = null;
			foreach ($routes['routes'] as $r) {
				if ($r['url'] === $url && ($r['verb'] ?? 'GET') === 'GET') {
					$route = $r;
				}
			}
			$this->assertTrue($route !== null, $url . ' is a route');
			[$controller, $method] = explode('#', $route['name']);
			$code = (string)file_get_contents($root . '/lib/Controller/' . str_replace('_', '', ucwords($controller, '_')) . 'Controller.php');
			$code = substr($code, 0, (int)strpos($code, 'function ' . $method . '('));
			$this->assertTrue(str_contains(substr($code, (int)strrpos($code, "\n\n")), 'NoCSRFRequired'), $url . ' needs NoCSRFRequired');
		}
	}
}
