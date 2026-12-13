/* SPDX-License-Identifier: AGPL-3.0-or-later
 * Bundled import processor. User-facing controls live in Scanning settings.
 */
(function (root) {
  'use strict';
  root.PF.modules.register('browser_ocr', {
    createProcessor: function () { return root.PF.imports.createOcrProcessor(); },
  });
}(window));
