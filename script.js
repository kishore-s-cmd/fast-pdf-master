// --- NAVIGATION LOGIC ---
const navItems = document.querySelectorAll('.nav-item');
const sections = document.querySelectorAll('.tool-section');
const mobileMenu = document.getElementById('mobile-menu');
const navLinks = document.querySelector('.nav-links');

// Switch Tabs
navItems.forEach(item => {
    item.addEventListener('click', (e) => {
        e.preventDefault();
        
        // Remove active class from links
        navItems.forEach(nav => nav.classList.remove('active-link'));
        item.classList.add('active-link');

        // Hide all sections
        sections.forEach(sec => sec.classList.remove('active-tool'));

        // Show target section
        const targetId = item.getAttribute('data-target');
        document.getElementById(targetId).classList.add('active-tool');

        // Close mobile menu if open
        navLinks.classList.remove('active');
    });
});

// Mobile Menu Toggle
mobileMenu.addEventListener('click', () => {
    navLinks.classList.toggle('active');
});


// --- MERGE TOOL LOGIC ---
let mergeFiles = [];
const mergeInput = document.getElementById('file-input-merge');
const mergeBtn = document.getElementById('merge-btn');

mergeInput.addEventListener('change', (e) => handleMergeFiles(e.target.files));

function handleMergeFiles(files) {
    for (const file of files) {
        if (file.type === 'application/pdf') {
            mergeFiles.push(file);
            addToList('file-list-merge', file.name);
        }
    }
    if (mergeFiles.length >= 2) mergeBtn.disabled = false;
}

mergeBtn.addEventListener('click', async () => {
    updateStatus('status-merge', 'Merging...', 'black');
    try {
        const { PDFDocument } = PDFLib;
        const mergedPdf = await PDFDocument.create();

        for (const file of mergeFiles) {
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await PDFDocument.load(arrayBuffer);
            const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
            copiedPages.forEach((page) => mergedPdf.addPage(page));
        }

        const pdfBytes = await mergedPdf.save();
        downloadBlob(pdfBytes, 'merged.pdf', 'application/pdf');
        updateStatus('status-merge', 'Success! Download started.', 'green');
    } catch (err) {
        updateStatus('status-merge', 'Error merging files.', 'red');
    }
});


// --- SPLIT TOOL LOGIC ---
let splitFile = null;
const splitInput = document.getElementById('file-input-split');
const splitBtn = document.getElementById('split-btn');

splitInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file && file.type === 'application/pdf') {
        splitFile = file;
        document.getElementById('file-list-split').innerHTML = ''; // Clear previous
        addToList('file-list-split', file.name);
        splitBtn.disabled = false;
    }
});

splitBtn.addEventListener('click', async () => {
    updateStatus('status-split', 'Splitting...', 'black');
    try {
        const { PDFDocument } = PDFLib;
        const arrayBuffer = await splitFile.arrayBuffer();
        const sourcePdf = await PDFDocument.load(arrayBuffer);
        const pageCount = sourcePdf.getPageCount();

        const zip = new JSZip();

        // Loop through all pages and save them individually
        for (let i = 0; i < pageCount; i++) {
            const newPdf = await PDFDocument.create();
            const [copiedPage] = await newPdf.copyPages(sourcePdf, [i]);
            newPdf.addPage(copiedPage);
            const pdfBytes = await newPdf.save();
            
            // Add to zip
            zip.file(`page-${i + 1}.pdf`, pdfBytes);
        }

        // Generate Zip
        const zipContent = await zip.generateAsync({ type: "blob" });
        saveAs(zipContent, "split-pages.zip");
        updateStatus('status-split', 'Done! Zip downloaded.', 'green');

    } catch (err) {
        console.error(err);
        updateStatus('status-split', 'Error splitting file.', 'red');
    }
});

// --- COMPRESS TOOL LOGIC (UPDATED) ---
let compressFile = null;
const compressInput = document.getElementById('file-input-compress');
const compressBtn = document.getElementById('compress-btn');
const qualitySlider = document.getElementById('quality-slider');
const qualityValue = document.getElementById('quality-value');
const compressControls = document.getElementById('compress-controls');

// Setup PDF.js Worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// Update Slider Text
qualitySlider.addEventListener('input', (e) => {
    // Convert 0.1-1.0 to Percentage
    const percent = Math.round(e.target.value * 100);
    qualityValue.innerText = `${percent}%`;
});

compressInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file && file.type === 'application/pdf') {
        compressFile = file;
        document.getElementById('file-list-compress').innerHTML = '';
        addToList('file-list-compress', file.name);
        
        // Show controls and enable button
        compressControls.style.display = 'block';
        compressBtn.disabled = false;
    }
});

compressBtn.addEventListener('click', async () => {
    updateStatus('status-compress', 'Processing pages... (This may take a moment)', 'black');
    compressBtn.disabled = true;

    try {
        const fileArrayBuffer = await compressFile.arrayBuffer();
        const pdf = await pdfjsLib.getDocument(fileArrayBuffer).promise;
        const { PDFDocument } = PDFLib;
        
        // Create a new PDF
        const newPdf = await PDFDocument.create();
        const quality = parseFloat(qualitySlider.value); // 0.1 to 1.0

        for (let i = 1; i <= pdf.numPages; i++) {
            updateStatus('status-compress', `Compressing Page ${i} of ${pdf.numPages}...`, 'blue');
            
            // 1. Get Page
            const page = await pdf.getPage(i);
            const viewport = page.getViewport({ scale: 1.5 }); // Scale 1.5 maintains decent readability
            
            // 2. Render to Canvas
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            canvas.height = viewport.height;
            canvas.width = viewport.width;

            await page.render({ canvasContext: context, viewport: viewport }).promise;

            // 3. Convert Canvas to Compressed JPEG
            const imgDataUrl = canvas.toDataURL('image/jpeg', quality);
            
            // 4. Embed Image into new PDF
            const jpgImage = await newPdf.embedJpg(imgDataUrl);
            const newPage = newPdf.addPage([viewport.width, viewport.height]);
            newPage.drawImage(jpgImage, {
                x: 0,
                y: 0,
                width: viewport.width,
                height: viewport.height,
            });
        }

        const pdfBytes = await newPdf.save();
        downloadBlob(pdfBytes, `compressed-${compressFile.name}`, 'application/pdf');
        updateStatus('status-compress', 'Done! Compressed PDF downloaded.', 'green');
        compressBtn.disabled = false;

    } catch (err) {
        console.error(err);
        updateStatus('status-compress', 'Error during compression. Try a simpler file.', 'red');
        compressBtn.disabled = false;
    }
});


// --- HELPER FUNCTIONS ---
function addToList(listId, name) {
    const item = document.createElement('div');
    item.className = 'file-item';
    item.innerHTML = `<i class="fas fa-file-pdf"></i> ${name}`;
    document.getElementById(listId).appendChild(item);
}

function updateStatus(elementId, text, color) {
    const el = document.getElementById(elementId);
    el.innerText = text;
    el.style.color = color;
}

function downloadBlob(data, fileName, mimeType) {
    const blob = new Blob([data], { type: mimeType });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = fileName;
    link.click();
}