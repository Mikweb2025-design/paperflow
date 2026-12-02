<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

return [
	'routes' => [
		['name' => 'page#index', 'url' => '/', 'verb' => 'GET'],
		['name' => 'scan#index', 'url' => '/scan', 'verb' => 'GET'],
		['name' => 'scan#asset', 'url' => '/scan/{asset}', 'verb' => 'GET', 'requirements' => ['asset' => 'manifest\.webmanifest|sw\.js|icon-(180|192|512)\.png']],
		['name' => 'api#inbox', 'url' => '/api/inbox', 'verb' => 'GET'],
		['name' => 'api#process', 'url' => '/api/process', 'verb' => 'POST'],
		['name' => 'api#docs', 'url' => '/api/docs', 'verb' => 'GET'],
		['name' => 'api#doc', 'url' => '/api/doc/{id}', 'verb' => 'GET', 'requirements' => ['id' => '\d+']],
		['name' => 'api#update', 'url' => '/api/doc/{id}', 'verb' => 'PUT', 'requirements' => ['id' => '\d+']],
		['name' => 'api#accept', 'url' => '/api/doc/{id}/accept', 'verb' => 'POST', 'requirements' => ['id' => '\d+']],
		['name' => 'api#ignore', 'url' => '/api/doc/{id}/ignore', 'verb' => 'POST', 'requirements' => ['id' => '\d+']],
		['name' => 'api#reprocess', 'url' => '/api/doc/{id}/reprocess', 'verb' => 'POST', 'requirements' => ['id' => '\d+']],
		['name' => 'api#thumb', 'url' => '/api/doc/{id}/thumb', 'verb' => 'GET', 'requirements' => ['id' => '\d+']],
		['name' => 'api#file', 'url' => '/api/doc/{id}/file', 'verb' => 'GET', 'requirements' => ['id' => '\d+']],
		['name' => 'api#undo', 'url' => '/api/undo/{logId}', 'verb' => 'POST', 'requirements' => ['logId' => '\d+']],
		['name' => 'api#history', 'url' => '/api/history', 'verb' => 'GET'],
		['name' => 'api#overview', 'url' => '/api/overview', 'verb' => 'GET'],
		['name' => 'api#rules', 'url' => '/api/rules', 'verb' => 'GET'],
		['name' => 'api#saveRule', 'url' => '/api/rules', 'verb' => 'POST'],
		['name' => 'api#deleteRule', 'url' => '/api/rules/{id}', 'verb' => 'DELETE', 'requirements' => ['id' => '\d+']],
		['name' => 'api#testRule', 'url' => '/api/rules/test', 'verb' => 'POST'],
		['name' => 'api#settings', 'url' => '/api/settings', 'verb' => 'GET'],
		['name' => 'api#saveSettings', 'url' => '/api/settings', 'verb' => 'POST'],
		['name' => 'insights#subscriptions', 'url' => '/api/subscriptions', 'verb' => 'GET'],
		['name' => 'insights#warranties', 'url' => '/api/warranties', 'verb' => 'GET'],
		['name' => 'insights#tax', 'url' => '/api/tax', 'verb' => 'GET'],
		['name' => 'insights#taxPackage', 'url' => '/api/tax/{year}/package', 'verb' => 'GET', 'requirements' => ['year' => '\d{4}']],
		['name' => 'insights#ask', 'url' => '/api/ask', 'verb' => 'POST'],
		['name' => 'insights#cashflow', 'url' => '/api/cashflow', 'verb' => 'GET'],
		['name' => 'insights#cancelDraft', 'url' => '/api/cancel/{item}', 'verb' => 'GET', 'requirements' => ['item' => '[0-9a-f]{12}']],
		['name' => 'insights#cancelCreate', 'url' => '/api/cancel/{item}', 'verb' => 'POST', 'requirements' => ['item' => '[0-9a-f]{12}']],
		['name' => 'insights#cancelConfirm', 'url' => '/api/cancel/{item}/confirm', 'verb' => 'POST', 'requirements' => ['item' => '[0-9a-f]{12}']],
		['name' => 'insights#cancelDelete', 'url' => '/api/cancel/{item}', 'verb' => 'DELETE', 'requirements' => ['item' => '[0-9a-f]{12}']],
		['name' => 'api#statement', 'url' => '/api/statement/{id}', 'verb' => 'GET', 'requirements' => ['id' => '\d+']],
		['name' => 'api#confirmPayment', 'url' => '/api/statement/{id}/confirm', 'verb' => 'POST', 'requirements' => ['id' => '\d+']],
		['name' => 'api#notDuplicate', 'url' => '/api/doc/{id}/notdup', 'verb' => 'POST', 'requirements' => ['id' => '\d+']],
		['name' => 'admin#get', 'url' => '/admin/config', 'verb' => 'GET'],
		['name' => 'admin#save', 'url' => '/admin/config', 'verb' => 'POST'],
		['name' => 'admin#aiTest', 'url' => '/admin/ai-test', 'verb' => 'POST'],
		['name' => 'admin#tools', 'url' => '/admin/tools', 'verb' => 'GET'],
	],
];
