/* SPDX-License-Identifier: AGPL-3.0-or-later
 * Shared, non-overwriting WebDAV upload for the importer and standalone OCR page.
 */
(function (root) {
  'use strict';
  var U = {};
  U.url = function (dav, folder, name) { return dav.replace(/\/+$/, '') + '/' + folder.split('/').filter(Boolean).concat(name ? [name] : []).map(encodeURIComponent).join('/'); };
  U.candidate = function (name, attempt) {
    if (!attempt) { return name; }
    var match = /^(.*?)(\.[^.]*)?$/.exec(name);
    return match[1] + ' (' + (attempt + 1) + ')' + (match[2] || '');
  };
  U.request = function (method, url, body, options) {
    return new Promise(function (resolve, reject) {
      var signal = options.signal;
      if (signal && signal.aborted) { reject(new DOMException('Cancelled', 'AbortError')); return; }
      var x = new XMLHttpRequest(), abort = function () { x.abort(); };
      x.open(method, url);
      x.setRequestHeader('requesttoken', options.token || '');
      x.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
      if (method === 'PUT') { x.setRequestHeader('If-None-Match', '*'); x.setRequestHeader('Content-Type', body.type || 'application/octet-stream'); }
      var finish = function (error) {
        if (signal) { signal.removeEventListener('abort', abort); }
        error ? reject(error) : resolve(x.status);
      };
      x.onload = function () { finish(); };
      x.onerror = function () { finish(new Error('network')); };
      x.onabort = function () { finish(new DOMException('Cancelled', 'AbortError')); };
      x.upload.onprogress = function (event) { if (options.onProgress && event.lengthComputable) { options.onProgress(event.loaded / event.total); } };
      if (signal) { signal.addEventListener('abort', abort, { once: true }); }
      x.send(body || null);
    });
  };
  U.send = async function (dav, folder, file, onProgress, options) {
    options = Object.assign({}, options || {}, { onProgress: onProgress });
    if (!file || !file.name || /[/\\\x00-\x1f]/.test(file.name)) { throw new Error('invalid_filename'); }
    var request = options.request || U.request, made = false;
    var call = function (method, url, body) {
      if (options.signal && options.signal.aborted) { throw new DOMException('Cancelled', 'AbortError'); }
      return request(method, url, body, options);
    };
    for (var attempt = 0; attempt < 20; attempt++) {
      var name = U.candidate(file.name, attempt);
      var status = await call('PUT', U.url(dav, folder, name), file);
      if ((status === 404 || status === 409) && !made) {
        var parts = folder.split('/').filter(Boolean);
        for (var i = 0; i < parts.length; i++) {
          var result = await call('MKCOL', U.url(dav, parts.slice(0, i + 1).join('/')), null);
          if (result !== 201 && result !== 405) { throw new Error('HTTP ' + result); }
        }
        made = true; attempt--; continue;
      }
      if (status >= 200 && status < 300) { if (onProgress) { onProgress(1); } return name; }
      if (status !== 412) { throw new Error('HTTP ' + status); }
    }
    throw new Error('HTTP 412');
  };
  root.PFUpload = U;
  if (typeof module !== 'undefined' && module.exports) { module.exports = U; }
}(typeof window !== 'undefined' ? window : globalThis));
