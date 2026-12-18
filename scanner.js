'use strict';

(function () {
    const originalRender = render;
    let enginePromise = null;
    let currentScanner = null;

    // Charge le moteur OCR seulement au moment de la lecture.
    function loadOCR() {
        if (window.Tesseract) {
            return Promise.resolve(window.Tesseract);
        }

        if (!enginePromise) {
            enginePromise = new Promise((resolve, reject) => {
                const script = document.createElement('script');
                script.src =
                    'https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/6.0.1/tesseract.min.js';

                script.onload = () => {
                    if (window.Tesseract) {
                        resolve(window.Tesseract);
                    } else {
                        reject(new Error('Moteur OCR indisponible'));
                    }
                };

                script.onerror = () => {
                    script.remove();
                    reject(new Error('Chargement OCR impossible'));
                };

                document.head.append(script);
            }).catch(error => {
                enginePromise = null;
                throw error;
            });
        }

        return enginePromise;
    }

    // Redresse le contraste local pour limiter l'effet des ombres du papier.
    function enhanceCanvas(canvas, ctx) {
        const w = canvas.width;
        const h = canvas.height;
        const pixels = ctx.getImageData(0, 0, w, h);
        const data = pixels.data;
        const gray = new Uint8Array(w * h);
        const stride = w + 1;
        const sums = new Uint32Array(stride * (h + 1));

        for (let y = 0; y < h; y++) {
            let line = 0;
            for (let x = 0; x < w; x++) {
                const i = y * w + x;
                const j = i * 4;
                gray[i] = Math.round(
                    0.299 * data[j] +
                    0.587 * data[j + 1] +
                    0.114 * data[j + 2]
                );
                line += gray[i];
                sums[(y + 1) * stride + x + 1] =
                    sums[y * stride + x + 1] + line;
            }
        }

        const radius = Math.max(8, Math.min(42, Math.round(Math.min(w, h) / 45)));

        for (let y = 0; y < h; y++) {
            const y0 = Math.max(0, y - radius);
            const y1 = Math.min(h, y + radius + 1);

            for (let x = 0; x < w; x++) {
                const x0 = Math.max(0, x - radius);
                const x1 = Math.min(w, x + radius + 1);
                const i = y * w + x;
                const j = i * 4;

                const average = (
                    sums[y1 * stride + x1] -
                    sums[y0 * stride + x1] -
                    sums[y1 * stride + x0] +
                    sums[y0 * stride + x0]
                ) / ((x1 - x0) * (y1 - y0));

                const smooth = (
                    gray[i] +
                    gray[y * w + Math.max(0, x - 1)] +
                    gray[y * w + Math.min(w - 1, x + 1)] +
                    gray[Math.max(0, y - 1) * w + x] +
                    gray[Math.min(h - 1, y + 1) * w + x]
                ) / 5;

                const level = Math.max(0, Math.min(255,
                    235 + (0.7 * gray[i] + 0.3 * smooth - average) * 4
                ));

                data[j] = data[j + 1] = data[j + 2] = level;
                data[j + 3] = 255;
            }
        }

        ctx.putImageData(pixels, 0, 0);
    }

    async function preparePhoto(file, url, enhanced, crop) {
        if (!enhanced && crop.every(n => n === 0)) return file;

        const picture = new Image();
        await new Promise((resolve, reject) => {
            picture.onload = resolve;
            picture.onerror = () => reject(new Error('Image non lisible'));
            picture.src = url;
        });

        const w = picture.naturalWidth;
        const h = picture.naturalHeight;
        const [top, right, bottom, left] = crop;
        const sx = Math.round(w * left / 100);
        const sy = Math.round(h * top / 100);
        const sw = w - sx - Math.round(w * right / 100);
        const sh = h - sy - Math.round(h * bottom / 100);

        if (sw < 20 || sh < 20) throw new Error('Recadrage trop petit');

        // Limite la mémoire utilisée sur les téléphones.
        const factor = Math.min(
            enhanced ? 2 : 1,
            2400 / Math.max(sw, sh),
            Math.sqrt(4000000 / (sw * sh))
        );

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(sw * factor));
        canvas.height = Math.max(1, Math.round(sh * factor));
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        if (!ctx) throw new Error('Préparation de l’image impossible');

        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(picture, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

        if (enhanced) enhanceCanvas(canvas, ctx);
        return canvas;
    }

    function createScanner() {
        const root = el('section', '', 'panel');
        const home = stockHome;
        const epoch = stockEpoch;
        let photo = null;
        let photoUrl = null;
        let worker = null;
        let disposed = false;
        let reading = false;

        root.append(
            el('h2', 'Scanner un ticket'),
            el('p',
                'Photographiez le ticket à plat, dans un endroit bien éclairé.',
                'muted')
        );

        const camera = document.createElement('input');
        camera.type = 'file';
        camera.accept = 'image/*';
        camera.setAttribute('capture', 'environment');
        camera.hidden = true;

        const gallery = document.createElement('input');
        gallery.type = 'file';
        gallery.accept = 'image/*';
        gallery.hidden = true;

        const buttons = el('div', '', 'stock-actions');
        const take = btn('Prendre une photo', () => camera.click());
        const choose = btn('Choisir une image', () => gallery.click());

        buttons.append(take, choose);

        const preview = document.createElement('img');
        preview.alt = 'Aperçu du ticket sélectionné';
        preview.hidden = true;
        preview.style.display = 'block';
        preview.style.maxWidth = '100%';
        preview.style.margin = 'auto';
        preview.style.maxHeight = '380px';
        preview.style.objectFit = 'contain';

        const modeLabel = el('label', 'Mode de lecture');
        const mode = document.createElement('select');

        for (const [value, label] of [
            ['enhanced', 'Image améliorée (recommandé)'],
            ['original', 'Image originale']
        ]) {
            const option = el('option', label);
            option.value = value;
            mode.append(option);
        }
        mode.value = 'enhanced';
        modeLabel.append(mode);

        const cropPanel = el('details', '');
        cropPanel.append(el('summary', 'Recadrer le ticket (facultatif)'));
        const sliders = [];

        for (const label of ['Haut', 'Droite', 'Bas', 'Gauche']) {
            const field = el('label', label);
            const slider = document.createElement('input');
            slider.type = 'range';
            slider.min = '0';
            slider.max = '40';
            slider.step = '1';
            slider.value = '0';
            slider.setAttribute('aria-label', 'Retirer une marge : ' + label);
            slider.oninput = updateCropPreview;
            sliders.push(slider);
            field.append(slider);
            cropPanel.append(field);
        }

        function updateCropPreview() {
            preview.style.clipPath =
                'inset(' + sliders.map(s => s.value + '%').join(' ') + ')';
        }

        const resetCrop = btn('Réinitialiser le recadrage', () => {
            sliders.forEach(s => s.value = '0');
            updateCropPreview();
        });
        cropPanel.append(resetCrop);

        const read = btn('Lire le ticket', recognize);
        read.disabled = true;

        const status = el('p', 'Aucun ticket sélectionné.', 'muted');
        status.setAttribute('role', 'status');

        const outputLabel = el('label', 'Texte reconnu (modifiable)');
        const output = document.createElement('textarea');
        output.rows = 12;
        output.style.width = '100%';
        output.style.font = 'inherit';
        output.style.padding = '10px';
        output.style.borderRadius = '8px';
        output.style.border = '1px solid #b7c4b8';
        output.placeholder = 'Le texte du ticket apparaîtra ici.';
        outputLabel.append(output);

        const copy = btn('Copier le texte', async () => {
            if (!output.value.trim()) return;
            try {
                await navigator.clipboard.writeText(output.value);
                status.textContent = 'Texte copié.';
            } catch (error) {
                output.focus();
                output.select();
                status.textContent =
                    'Texte sélectionné : utilisez la fonction Copier.';
            }
        });

        function selectPhoto(file) {
            if (!file || disposed || reading) return;
            if (
                file.size > 20 * 1024 * 1024 ||
                (file.type && !file.type.startsWith('image/'))
            ) {
                status.textContent = 'Choisissez une image de moins de 20 Mo.';
                return;
            }

            if (photoUrl) URL.revokeObjectURL(photoUrl);
            photo = file;
            photoUrl = URL.createObjectURL(file);
            preview.src = photoUrl;
            preview.hidden = false;
            sliders.forEach(s => s.value = '0');
            updateCropPreview();
            output.value = '';
            read.disabled = false;
            status.textContent = 'Ticket prêt à être lu.';
        }

        camera.onchange = () => {
            selectPhoto(camera.files[0]);
            camera.value = '';
        };

        gallery.onchange = () => {
            selectPhoto(gallery.files[0]);
            gallery.value = '';
        };

        function validSession() {
            return !disposed &&
                stockHome === home &&
                stockEpoch === epoch;
        }

        async function recognize() {
            if (!photo || read.disabled || !validSession()) return;

            reading = true;
            take.disabled = true;
            choose.disabled = true;
            mode.disabled = true;
            resetCrop.disabled = true;
            sliders.forEach(s => s.disabled = true);
            read.disabled = true;
            output.value = '';
            status.textContent = 'Préparation de l’image…';

            try {
                const prepared = await preparePhoto(
                    photo, photoUrl, mode.value === 'enhanced',
                    sliders.map(s => Number(s.value))
                );
                if (!validSession()) return;

                status.textContent = 'Chargement du moteur de lecture…';
                const OCR = await loadOCR();
                if (!validSession()) return;

                worker = await OCR.createWorker('fra', 1, {
                    workerPath:
                        'https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/6.0.1/worker.min.js',
                    logger: message => {
                        if (!validSession()) return;
                        if (message.status === 'recognizing text') {
                            status.textContent = 'Lecture du ticket : ' +
                                Math.round(message.progress * 100) + ' %';
                        }
                    }
                });

                if (!validSession()) return;

                const result = await worker.recognize(prepared);

                if (!validSession()) return;

                output.value = result.data.text || '';
                status.textContent = output.value.trim()
                    ? 'Lecture terminée. Vérifiez le texte.'
                    : 'Aucun texte reconnu. Essayez une photo plus nette.';
            } catch (error) {
                if (validSession()) {
                    status.textContent =
                        'Lecture impossible. Vérifiez la connexion ou essayez une autre image.';
                }
            } finally {
                if (worker) {
                    const finished = worker;
                    worker = null;
                    try {
                        await finished.terminate();
                    } catch (error) {}
                }

                reading = false;
                if (validSession()) {
                    mode.disabled = false;
                    resetCrop.disabled = false;
                    sliders.forEach(s => s.disabled = false);
                    take.disabled = false;
                    choose.disabled = false;
                    read.disabled = !photo;
                }
            }
        }

        root.append(
            camera, gallery, buttons, preview, modeLabel, cropPanel, read, status,
            outputLabel, copy,
            el('p',
                'Test de lecture uniquement. Aucun stock n’est modifié.',
                'muted')
        );

        return {
            root,
            home,
            epoch,
            dispose() {
                disposed = true;
                if (photoUrl) URL.revokeObjectURL(photoUrl);
                photo = null;

                if (worker) {
                    const running = worker;
                    worker = null;
                    running.terminate().catch(() => {});
                }
            }
        };
    }

    render = function () {
        const showScanner =
            active === 'scan' && !search.value.trim() && Boolean(stockHome);

        if (!showScanner) {
            if (currentScanner) currentScanner.dispose();
            currentScanner = null;
            return originalRender();
        }

        if (
            currentScanner &&
            currentScanner.home === stockHome &&
            currentScanner.epoch === stockEpoch &&
            currentScanner.root.isConnected
        ) {
            return;
        }

        if (currentScanner) currentScanner.dispose();

        originalRender();
        content.replaceChildren();

        currentScanner = createScanner();

        content.append(
            el('h1', 'Scanner mes courses'),
            currentScanner.root
        );
    };

    search.removeEventListener('input', originalRender);
    search.addEventListener('input', render);
})();
