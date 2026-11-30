/*
 * Plays our own MP4s without a <video>: phones in Low Power Mode refuse to start
 * videos by themselves, but will decode the frames for a canvas.
 * cdFilm(canvas, url, { loop, onstart, onend, onfail }) returns { stop }.
 */
window.cdFilm = function (canvas, url, o) {
  var stopped = false;
  var queue = [];
  var dec;
  var fail = function (e) {
    if (stopped) return;
    stop();
    o.onfail && o.onfail(e);
  };
  function stop() {
    stopped = true;
    queue.forEach(function (f) {
      f.close();
    });
    queue = [];
    try {
      dec && dec.state !== "closed" && dec.close();
    } catch {}
  }

  /** Just enough MP4: one video track, index at the front. */
  function parse(buf) {
    var d = new DataView(buf);
    var name = function (p) {
      return String.fromCharCode(d.getUint8(p), d.getUint8(p + 1), d.getUint8(p + 2), d.getUint8(p + 3));
    };
    var found = {};
    (function walk(from, to) {
      for (var p = from; p + 8 <= to; ) {
        var size = d.getUint32(p);
        var type = name(p + 4);
        if (size < 8) break;
        found[type] = { at: p + 8, end: p + size };
        if (/^(moov|trak|mdia|minf|stbl)$/.test(type)) walk(p + 8, p + size);
        p += size;
      }
    })(0, buf.byteLength);
    var at = function (t) {
      return found[t].at;
    };
    var entry = at("stsd") + 8;
    var width = d.getUint16(entry + 8 + 24);
    var height = d.getUint16(entry + 8 + 26);
    var avcc;
    for (var p = entry + 86, end = entry + d.getUint32(entry); p + 8 <= end; p += d.getUint32(p)) if (name(p + 4) === "avcC") avcc = new Uint8Array(buf, p + 8, d.getUint32(p) - 8);
    var scale = d.getUint8(at("mdhd")) ? d.getUint32(at("mdhd") + 20) : d.getUint32(at("mdhd") + 12);
    var n = d.getUint32(at("stsz") + 8);
    var fixed = d.getUint32(at("stsz") + 4);
    var runs = function (box, signed) {
      var out = [];
      if (!found[box]) return out;
      for (var i = 0, c = d.getUint32(at(box) + 4); i < c; i++) for (var k = d.getUint32(at(box) + 8 + i * 8); k > 0; k--) out.push(signed ? d.getInt32(at(box) + 12 + i * 8) : d.getUint32(at(box) + 12 + i * 8));
      return out;
    };
    var deltas = runs("stts");
    var shifts = runs("ctts", true);
    var keys = {};
    if (found.stss) for (var i = 0, c = d.getUint32(at("stss") + 4); i < c; i++) keys[d.getUint32(at("stss") + 8 + i * 4) - 1] = 1;
    var wide = !!found.co64;
    var chunks = at(wide ? "co64" : "stco");
    var samples = [];
    var map = [];
    for (i = 0, c = d.getUint32(at("stsc") + 4); i < c; i++) map.push([d.getUint32(at("stsc") + 8 + i * 12) - 1, d.getUint32(at("stsc") + 12 + i * 12)]);
    var time = 0;
    for (i = 0, c = d.getUint32(chunks + 4); i < c && samples.length < n; i++) {
      var off = wide ? Number(d.getBigUint64(chunks + 8 + i * 8)) : d.getUint32(chunks + 8 + i * 4);
      var per = 0;
      for (var m = 0; m < map.length; m++) if (map[m][0] <= i) per = map[m][1];
      for (var s = 0; s < per && samples.length < n; s++) {
        var k = samples.length;
        var size = fixed || d.getUint32(at("stsz") + 12 + k * 4);
        samples.push({ data: new Uint8Array(buf, off, size), key: !found.stss || !!keys[k], ts: ((time + (shifts[k] || 0)) / scale) * 1e6 });
        time += deltas[k] || 0;
        off += size;
      }
    }
    return { samples: samples, avcc: avcc, width: width, height: height, length: (time / scale) * 1e6 };
  }

  fetch(url)
    .then(function (r) {
      if (!r.ok) throw new Error("film " + r.status);
      return r.arrayBuffer();
    })
    .then(function (buf) {
      if (stopped) return;
      var film = parse(buf);
      var hex = [1, 2, 3].map(function (i) {
        return ("0" + film.avcc[i].toString(16)).slice(-2);
      });
      dec = new VideoDecoder({
        output: function (f) {
          if (stopped) f.close();
          else queue.push(f);
        },
        error: fail,
      });
      dec.configure({ codec: "avc1." + hex.join(""), description: film.avcc, codedWidth: film.width, codedHeight: film.height });
      canvas.width = film.width;
      canvas.height = film.height;
      var ctx = canvas.getContext("2d");
      var next = 0;
      var lap = 0;
      var flushed = false;
      var began = 0;
      (function tick(now) {
        if (stopped) return;
        // Keep a few frames ahead, no more: each one holds memory.
        while (dec.state === "configured" && dec.decodeQueueSize + queue.length < 8 && !flushed) {
          var s = film.samples[next++];
          dec.decode(new EncodedVideoChunk({ type: s.key ? "key" : "delta", timestamp: s.ts + lap * film.length, data: s.data }));
          if (next < film.samples.length) continue;
          if (o.loop) {
            next = 0;
            lap++;
          } else {
            flushed = true;
            dec.flush().catch(function () {});
          }
        }
        if (queue.length && !began) {
          began = now || performance.now();
          o.onstart && o.onstart();
        }
        var t = ((now || performance.now()) - began) * 1000;
        var show;
        while (began && queue.length && queue[0].timestamp <= t) {
          if (show) show.close();
          show = queue.shift();
        }
        if (show) {
          ctx.drawImage(show, 0, 0, canvas.width, canvas.height);
          show.close();
        }
        if (!o.loop && began && t > film.length) {
          stop();
          o.onend && o.onend();
          return;
        }
        requestAnimationFrame(tick);
      })();
    })
    .catch(fail);
  return { stop: stop };
};
