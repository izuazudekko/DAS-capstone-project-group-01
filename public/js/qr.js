/* Small self-contained QR byte encoder; application code only calls QRCode(...). */
(function (global) {
  const ECC_CODEWORDS = [0, 7, 10, 15, 20, 26];
  const DATA_CODEWORDS = [0, 19, 34, 55, 80, 108];
  const ALIGNMENT = [[], [], [6, 18], [6, 22], [6, 26], [6, 30]];

  function glog(value) {
    const log = glog.table;
    return log[value];
  }

  glog.table = new Uint8Array(256);
  const exp = new Uint8Array(512);
  let value = 1;
  for (let i = 0; i < 255; i += 1) {
    exp[i] = value;
    glog.table[value] = i;
    value <<= 1;
    if (value & 0x100) value ^= 0x11d;
  }
  for (let i = 255; i < exp.length; i += 1) exp[i] = exp[i - 255];

  function gfMultiply(a, b) {
    if (a === 0 || b === 0) return 0;
    return exp[glog(a) + glog(b)];
  }

  function reedSolomon(data, eccCount) {
    const generator = new Uint8Array(eccCount + 1);
    generator[generator.length - 1] = 1;
    for (let i = 0; i < eccCount; i += 1) {
      for (let j = 0; j < generator.length; j += 1) {
        generator[j] = gfMultiply(generator[j], exp[i]) ^
          (j > 0 ? gfMultiply(generator[j - 1], 1) : 0);
      }
    }
    const result = new Uint8Array(data.length + eccCount);
    result.set(data);
    for (let i = 0; i < data.length; i += 1) {
      const factor = result[i];
      if (factor === 0) continue;
      for (let j = 0; j < eccCount + 1; j += 1) {
        result[i + j] ^= gfMultiply(generator[j], factor);
      }
    }
    return result.slice(result.length - eccCount);
  }

  function chooseVersion(byteLength) {
    for (let version = 1; version <= 5; version += 1) {
      const capacity = DATA_CODEWORDS[version] - (version <= 9 ? 2 : 3);
      if (byteLength <= capacity) return version;
    }
    throw new Error('QR text is too long');
  }

  function makeData(version, bytes) {
    const data = [];
    function add(value, count) {
      for (let i = count - 1; i >= 0; i -= 1) data.push((value >>> i) & 1);
    }
    add(0x4, 4);
    add(bytes.length, 8);
    for (const byte of bytes) add(byte, 8);
    const capacity = DATA_CODEWORDS[version] * 8;
    const terminator = Math.min(4, capacity - data.length);
    add(0, terminator);
    while (data.length % 8) data.push(0);
    let alternating = 0xec;
    for (let i = data.length; i < capacity; i += 8) {
      add(alternating, 8);
      alternating = alternating === 0xec ? 0x11 : 0xec;
    }
    const codewords = new Uint8Array(capacity / 8);
    for (let i = 0; i < codewords.length; i += 1) {
      let byte = 0;
      for (let j = 0; j < 8; j += 1) byte = (byte << 1) | data[i * 8 + j];
      codewords[i] = byte;
    }
    const ecc = reedSolomon(codewords, ECC_CODEWORDS[version]);
    return { codewords, ecc };
  }

  function bch(type, data) {
    let value = type === 'format' ? data << 10 : data << 12;
    const generator = type === 'format' ? 0x537 : 0x1f25;
    while ((type === 'format' ? 1 << 10 : 1 << 12) <= value) {
      let bit = 1 << 31 - Math.clz32(value);
      value ^= generator << (Math.max(0, 31 - Math.clz32(value)) - (type === 'format' ? 10 : 12));
      if (bit === 0) break;
    }
    return (data << (type === 'format' ? 10 : 12)) | value;
  }

  function formatInfo(mask) {
    const format = (0x1 << 3) | mask;
    let rem = format;
    for (let i = 0; i < 10; i += 1) rem = ((rem << 1) ^ ((rem & 0x200) ? 0x537 : 0)) & 0x3ff;
    return ((format << 10) | rem) ^ 0x5412;
  }

  function createMatrix(version, data, ecc, mask) {
    const size = version * 4 + 17;
    const modules = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const isFunction = Array.from({ length: size }, () => new Uint8Array(size));

    function reserve(x, y, value = 0) {
      modules[y][x] = value;
      isFunction[y][x] = 1;
    }

    function finder(cx, cy) {
      for (let dy = -1; dy <= 7; dy += 1) {
        for (let dx = -1; dx <= 7; dx += 1) {
          const x = cx + dx;
          const y = cy + dy;
          if (x < 0 || y < 0 || x >= size || y >= size) continue;
          const distance = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
          const dark = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6 &&
            (dx === 0 || dx === 6 || dy === 0 || dy === 6 ||
             (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4));
          reserve(x, y, dark ? 1 : 0);
        }
      }
    }

    finder(3, 3);
    finder(size - 4, 3);
    finder(3, size - 4);

    for (let i = 0; i < size; i += 1) {
      reserve(i, 6, i % 2 === 0 ? 1 : 0);
      reserve(6, i, i % 2 === 0 ? 1 : 0);
    }

    for (const x of ALIGNMENT[version]) {
      for (const y of ALIGNMENT[version]) {
        if (isFunction[y][x]) continue;
        for (let dy = -2; dy <= 2; dy += 1) {
          for (let dx = -2; dx <= 2; dx += 1) {
            reserve(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1 ? 1 : 0);
          }
        }
      }
    }

    for (let i = 0; i < size; i += 1) {
      reserve(8, i, 0);
      reserve(i, 8, 0);
    }
    reserve(size - 8, 8, 1);

    const format = formatInfo(mask);
    for (let i = 0; i <= 5; i += 1) reserve(8, i, (format >>> i) & 1);
    reserve(8, 7, (format >>> 6) & 1);
    reserve(8, 8, (format >>> 7) & 1);
    reserve(7, 8, (format >>> 8) & 1);
    for (let i = 9; i < 15; i += 1) reserve(14 - i, 8, (format >>> i) & 1);
    for (let i = 0; i < 8; i += 1) reserve(size - 1 - i, 8, (format >>> i) & 1);
    for (let i = 8; i < 15; i += 1) reserve(8, size - 15 + i, (format >>> i) & 1);

    const stream = new Uint8Array(data.length + ecc.length);
    stream.set(data);
    stream.set(ecc, data.length);
    let bitIndex = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vertical = 0; vertical < size; vertical += 1) {
        for (let offset = 0; offset < 2; offset += 1) {
          const x = right - offset;
          const upward = ((right - 1) & 1) === 0;
          const y = upward ? size - 1 - vertical : vertical;
          if (x < 0 || isFunction[y][x]) continue;
          let bit = 0;
          if (bitIndex < stream.length * 8) {
            bit = (stream[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1;
          }
          bitIndex += 1;
          let masked = bit;
          if (mask === 0) masked ^= (x + y) % 2 === 0 ? 1 : 0;
          modules[y][x] = masked;
        }
      }
    }
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (modules[y][x] === -1) modules[y][x] = 0;
      }
    }
    return modules;
  }

  function draw(element, text, width, height) {
    const bytes = new TextEncoder().encode(text);
    const version = chooseVersion(bytes.length);
    const encoded = makeData(version, bytes);
    const matrix = createMatrix(version, encoded.codewords, encoded.ecc, 0);
    const size = matrix.length;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'QR code for ticket');
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#000000';
    const scale = Math.floor(Math.min(width, height) / (size + 8));
    const left = Math.floor((width - scale * (size + 8)) / 2);
    const top = Math.floor((height - scale * (size + 8)) / 2);
    context.fillStyle = '#ffffff';
    context.fillRect(left, top, scale * (size + 8), scale * (size + 8));
    context.fillStyle = '#000000';
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (matrix[y][x]) {
          context.fillRect(left + (x + 4) * scale, top + (y + 4) * scale, scale, scale);
        }
      }
    }
    element.replaceChildren(canvas);
  }

  function QRCode(element, options) {
    const target = typeof element === 'string' ? document.querySelector(element) : element;
    if (!target) throw new Error('QR target element not found');
    draw(target, String(options?.text ?? ''), Number(options?.width ?? 160), Number(options?.height ?? 160));
  }

  global.QRCode = QRCode;
})(window);
