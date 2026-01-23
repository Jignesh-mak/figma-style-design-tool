class DesignEditor {
    constructor() {
        this.elements = [];
        this.selectedElementId = null;
        this.nextId = 1;
        this.canvas = document.getElementById('canvas');
        this.canvasContainer = document.querySelector('.canvas-container');
        this.canvasRect = null;
        
        this.isDragging = false;
        this.isResizing = false;
        this.resizeHandle = null;
        
        this.history = [];
        this.historyIndex = -1;
        this.maxHistory = 50;
        
        this.zoom = 1;
        this.minZoom = 0.25;
        this.maxZoom = 2;
        
        this.init();
    }
    
    init() {
        this.updateCanvasRect();
        this.setupEventListeners();
        this.loadFromLocalStorage();
        this.saveHistory();
        
        window.addEventListener('resize', () => this.updateCanvasRect());
    }
    
    updateCanvasRect() {
        this.canvasRect = this.canvas.getBoundingClientRect();
    }
    
    setupEventListeners() {
        document.getElementById('addRectangle').addEventListener('click', () => this.addElement('rectangle'));
        document.getElementById('addCircle').addEventListener('click', () => this.addElement('circle'));
        document.getElementById('addText').addEventListener('click', () => this.addElement('text'));
        document.getElementById('addImage').addEventListener('click', () => this.addElement('image'));
        
        document.getElementById('toggleGrid').addEventListener('click', () => this.toggleGrid());
        document.getElementById('clearAll').addEventListener('click', () => this.clearAll());
        
        document.getElementById('undo').addEventListener('click', () => this.undo());
        document.getElementById('redo').addEventListener('click', () => this.redo());
        
        document.getElementById('saveLayout').addEventListener('click', () => this.save());
        document.getElementById('exportJSON').addEventListener('click', () => this.exportJSON());
        document.getElementById('exportHTML').addEventListener('click', () => this.exportHTML());
        
        document.getElementById('themeToggle').addEventListener('click', () => this.toggleTheme());
        
        document.getElementById('zoomIn').addEventListener('click', () => this.setZoom(this.zoom + 0.1));
        document.getElementById('zoomOut').addEventListener('click', () => this.setZoom(this.zoom - 0.1));
        document.getElementById('zoomReset').addEventListener('click', () => this.setZoom(1));
        
        this.canvas.addEventListener('mousedown', (e) => {
            if (e.target === this.canvas) this.deselectElement();
        });
        
        document.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        document.addEventListener('mouseup', () => this.handleMouseUp());
        document.addEventListener('keydown', (e) => this.handleKeyDown(e));
    }
    
    addElement(type) {
        const colors = {
            rectangle: 'linear-gradient(135deg, #3498db 0%, #2980b9 100%)',
            circle: 'linear-gradient(135deg, #e74c3c 0%, #c0392b 100%)',
            text: 'linear-gradient(135deg, #27ae60 0%, #229954 100%)',
            image: '#95a5a6'
        };
        
        const element = {
            id: `element-${this.nextId++}`,
            type,
            x: 50 + (this.elements.length * 20),
            y: 50 + (this.elements.length * 20),
            width: type === 'text' ? 200 : type === 'image' ? 200 : 150,
            height: type === 'text' ? 60 : type === 'image' ? 150 : 150,
            backgroundColor: colors[type],
            rotation: 0,
            zIndex: this.elements.length,
            text: type === 'text' ? 'Double click to edit' : '',
            borderRadius: type === 'circle' ? 50 : 8,
            opacity: 1
        };
        
        this.elements.push(element);
        this.renderElement(element);
        this.updateLayersPanel();
        this.selectElement(element.id);
        this.saveHistory();
    }
    
    renderElement(element) {
        const div = document.createElement('div');
        div.id = element.id;
        div.className = `canvas-element element-${element.type}`;
        div.style.left = `${element.x}px`;
        div.style.top = `${element.y}px`;
        div.style.width = `${element.width}px`;
        div.style.height = `${element.height}px`;
        div.style.background = element.backgroundColor;
        div.style.transform = `rotate(${element.rotation}deg)`;
        div.style.zIndex = element.zIndex;
        div.style.borderRadius = `${element.borderRadius}%`;
        div.style.opacity = element.opacity || 1;
        
        if (element.type === 'text') {
            div.textContent = element.text;
            div.addEventListener('dblclick', (e) => {
                e.stopPropagation();
                this.editText(element.id);
            });
        }
        
        if (element.type === 'image') {
            div.textContent = '🖼️';
            div.style.fontSize = '48px';
        }
        
        ['nw', 'ne', 'sw', 'se'].forEach(pos => {
            const handle = document.createElement('div');
            handle.className = `resize-handle ${pos}`;
            handle.dataset.position = pos;
            handle.addEventListener('mousedown', (e) => {
                e.stopPropagation();
                this.startResize(e, element.id, pos);
            });
            div.appendChild(handle);
        });
        
        div.addEventListener('mousedown', (e) => {
            if (e.target.classList.contains('resize-handle')) return;
            e.stopPropagation();
            this.selectElement(element.id);
            this.startDrag(e, element.id);
        });
        
        this.canvas.appendChild(div);
    }
    
    selectElement(elementId) {
        if (this.selectedElementId) {
            const prev = document.getElementById(this.selectedElementId);
            if (prev) prev.classList.remove('selected');
        }
        
        this.selectedElementId = elementId;
        const elem = document.getElementById(elementId);
        if (elem) elem.classList.add('selected');
        
        this.updatePropertiesPanel();
        this.updateLayersPanel();
    }
    
    deselectElement() {
        if (this.selectedElementId) {
            const elem = document.getElementById(this.selectedElementId);
            if (elem) elem.classList.remove('selected');
            this.selectedElementId = null;
            this.updatePropertiesPanel();
            this.updateLayersPanel();
        }
    }
    
    getSelectedElement() {
        return this.selectedElementId ? this.elements.find(el => el.id === this.selectedElementId) : null;
    }
    
    startDrag(e, elementId) {
        this.isDragging = true;
        this.updateCanvasRect();
        
        const elem = this.elements.find(el => el.id === elementId);
        if (!elem) return;
        
        this.dragData = {
            startX: e.clientX,
            startY: e.clientY,
            elemStartX: elem.x,
            elemStartY: elem.y
        };
        
        e.preventDefault();
    }
    
    handleMouseMove(e) {
        if (this.isDragging) this.drag(e);
        else if (this.isResizing) this.resize(e);
    }
    
    drag(e) {
        const elem = this.getSelectedElement();
        if (!elem) return;
        
        const dx = (e.clientX - this.dragData.startX) / this.zoom;
        const dy = (e.clientY - this.dragData.startY) / this.zoom;
        
        elem.x = Math.max(0, Math.min(this.dragData.elemStartX + dx, this.canvas.offsetWidth - elem.width));
        elem.y = Math.max(0, Math.min(this.dragData.elemStartY + dy, this.canvas.offsetHeight - elem.height));
        
        this.updateElementDOM(elem);
        this.updatePropertiesPanel();
    }
    
    handleMouseUp() {
        if (this.isDragging || this.isResizing) this.saveHistory();
        this.isDragging = false;
        this.isResizing = false;
        this.resizeHandle = null;
    }
    
    startResize(e, elementId, pos) {
        this.isResizing = true;
        this.resizeHandle = pos;
        this.updateCanvasRect();
        
        const elem = this.elements.find(el => el.id === elementId);
        if (!elem) return;
        
        this.resizeData = {
            startX: e.clientX,
            startY: e.clientY,
            startW: elem.width,
            startH: elem.height,
            startLeft: elem.x,
            startTop: elem.y
        };
        
        e.preventDefault();
        e.stopPropagation();
    }
    
    resize(e) {
        const elem = this.getSelectedElement();
        if (!elem || !this.resizeHandle) return;
        
        const dx = (e.clientX - this.resizeData.startX) / this.zoom;
        const dy = (e.clientY - this.resizeData.startY) / this.zoom;
        const min = 30;
        
        let w = this.resizeData.startW, h = this.resizeData.startH;
        let x = this.resizeData.startLeft, y = this.resizeData.startTop;
        
        switch(this.resizeHandle) {
            case 'se': w += dx; h += dy; break;
            case 'sw': w -= dx; h += dy; x += (this.resizeData.startW - (w = Math.max(min, this.resizeData.startW - dx))); break;
            case 'ne': w += dx; h -= dy; y += (this.resizeData.startH - (h = Math.max(min, this.resizeData.startH - dy))); break;
            case 'nw': w -= dx; h -= dy; x += (this.resizeData.startW - (w = Math.max(min, this.resizeData.startW - dx))); y += (this.resizeData.startH - (h = Math.max(min, this.resizeData.startH - dy))); break;
        }
        
        elem.width = Math.max(min, Math.min(w, this.canvas.offsetWidth - x));
        elem.height = Math.max(min, Math.min(h, this.canvas.offsetHeight - y));
        elem.x = Math.max(0, x);
        elem.y = Math.max(0, y);
        
        this.updateElementDOM(elem);
        this.updatePropertiesPanel();
    }
    
    updateLayersPanel() {
        const list = document.getElementById('layersList');
        list.innerHTML = '';
        
        [...this.elements].sort((a,b) => b.zIndex - a.zIndex).forEach(elem => {
            const item = document.createElement('div');
            item.className = 'layer-item' + (elem.id === this.selectedElementId ? ' selected' : '');
            
            const icons = {rectangle: '▭', circle: '●', text: 'T', image: '🖼️'};
            
            item.innerHTML = `
                <div class="layer-name">
                    <span class="layer-icon">${icons[elem.type]}</span>
                    ${elem.type.charAt(0).toUpperCase() + elem.type.slice(1)} ${elem.id.split('-')[1]}
                </div>
                <div class="layer-controls">
                    <button class="layer-btn" onclick="editor.moveLayer('${elem.id}', 1)">▲</button>
                    <button class="layer-btn" onclick="editor.moveLayer('${elem.id}', -1)">▼</button>
                </div>
            `;
            
            item.addEventListener('click', () => this.selectElement(elem.id));
            list.appendChild(item);
        });
    }
    
    moveLayer(id, dir) {
        const elem = this.elements.find(e => e.id === id);
        if (!elem) return;
        
        const target = this.elements.find(e => e.zIndex === elem.zIndex + dir);
        if (target) {
            target.zIndex -= dir;
            elem.zIndex += dir;
            this.updateAllElementsDOM();
            this.updateLayersPanel();
            this.saveHistory();
        }
    }
    
    updatePropertiesPanel() {
        const panel = document.getElementById('propertiesPanel');
        const elem = this.getSelectedElement();
        
        if (!elem) {
            panel.innerHTML = '<div class="no-selection"><div class="no-selection-icon">🎨</div><div>Select an element to edit its properties</div></div>';
            return;
        }
        
        panel.innerHTML = `
            <div class="property-row">
                <div class="property-group">
                    <label class="property-label">Width</label>
                    <input type="number" id="propWidth" class="property-input" value="${Math.round(elem.width)}" min="30">
                </div>
                <div class="property-group">
                    <label class="property-label">Height</label>
                    <input type="number" id="propHeight" class="property-input" value="${Math.round(elem.height)}" min="30">
                </div>
            </div>
            
            <div class="property-row">
                <div class="property-group">
                    <label class="property-label">X Position</label>
                    <input type="number" id="propX" class="property-input" value="${Math.round(elem.x)}">
                </div>
                <div class="property-group">
                    <label class="property-label">Y Position</label>
                    <input type="number" id="propY" class="property-input" value="${Math.round(elem.y)}">
                </div>
            </div>
            
            ${elem.type !== 'image' ? `
            <div class="property-group">
                <label class="property-label">Background</label>
                <input type="color" id="propColor" class="property-input" value="${this.extractColor(elem.backgroundColor)}">
            </div>` : ''}
            
            <div class="property-group">
                <label class="property-label">Rotation (°)</label>
                <input type="number" id="propRotation" class="property-input" value="${elem.rotation}" min="0" max="360">
            </div>
            
            <div class="property-group">
                <label class="property-label">Opacity</label>
                <input type="range" id="propOpacity" class="property-input" value="${(elem.opacity || 1) * 100}" min="0" max="100">
            </div>
            
            ${elem.type !== 'circle' ? `
            <div class="property-group">
                <label class="property-label">Border Radius (%)</label>
                <input type="range" id="propRadius" class="property-input" value="${elem.borderRadius || 0}" min="0" max="50">
            </div>` : ''}
            
            ${elem.type === 'text' ? `
            <div class="property-group">
                <label class="property-label">Text Content</label>
                <input type="text" id="propText" class="property-input" value="${elem.text}">
            </div>` : ''}
            
            <div class="property-group" style="margin-top: 30px;">
                <button onclick="editor.deleteElement('${elem.id}')" class="tool-btn tool-btn-danger" style="width: 100%;">
                    🗑️ Delete Element
                </button>
            </div>
        `;
        
        this.attachPropertyListeners();
    }
    
    extractColor(bg) {
        const match = bg.match(/#[0-9a-f]{6}/i);
        return match ? match[0] : '#3498db';
    }
    
    attachPropertyListeners() {
        const elem = this.getSelectedElement();
        if (!elem) return;
        
        const props = {
            propWidth: v => elem.width = Math.max(30, parseInt(v) || 30),
            propHeight: v => elem.height = Math.max(30, parseInt(v) || 30),
            propX: v => elem.x = Math.max(0, parseInt(v) || 0),
            propY: v => elem.y = Math.max(0, parseInt(v) || 0),
            propColor: v => elem.backgroundColor = v,
            propRotation: v => elem.rotation = parseInt(v) || 0,
            propOpacity: v => elem.opacity = parseInt(v) / 100,
            propRadius: v => elem.borderRadius = parseInt(v),
            propText: v => elem.text = v
        };
        
        Object.keys(props).forEach(id => {
            const input = document.getElementById(id);
            if (input) {
                input.addEventListener('input', (e) => {
                    props[id](e.target.value);
                    this.updateElementDOM(elem);
                });
                input.addEventListener('change', () => this.saveHistory());
            }
        });
    }
    
    editText(id) {
        const elem = this.elements.find(e => e.id === id);
        if (!elem || elem.type !== 'text') return;
        
        const dom = document.getElementById(id);
        if (!dom) return;
        
        dom.contentEditable = true;
        dom.focus();
        document.getSelection().selectAllChildren(dom);
        
        const finish = () => {
            dom.contentEditable = false;
            elem.text = dom.textContent;
            this.updatePropertiesPanel();
            this.saveHistory();
        };
        
        dom.addEventListener('blur', finish, {once: true});
        dom.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                dom.blur();
            }
        }, {once: true});
    }
    
    handleKeyDown(e) {
        if (e.target.contentEditable === 'true' || e.target.tagName === 'INPUT') return;
        
        const elem = this.getSelectedElement();
        if (!elem) return;
        
        if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            this.deleteElement(elem.id);
        } else if (e.ctrlKey || e.metaKey) {
            if (e.key === 'z') {
                e.preventDefault();
                e.shiftKey ? this.redo() : this.undo();
            }
        } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
            e.preventDefault();
            const move = 5;
            if (e.key === 'ArrowUp') elem.y = Math.max(0, elem.y - move);
            if (e.key === 'ArrowDown') elem.y = Math.min(this.canvas.offsetHeight - elem.height, elem.y + move);
            if (e.key === 'ArrowLeft') elem.x = Math.max(0, elem.x - move);
            if (e.key === 'ArrowRight') elem.x = Math.min(this.canvas.offsetWidth - elem.width, elem.x + move);
            this.updateElementDOM(elem);
            this.updatePropertiesPanel();
            this.saveHistory();
        }
    }
    
    deleteElement(id) {
        document.getElementById(id)?.remove();
        this.elements = this.elements.filter(e => e.id !== id);
        if (this.selectedElementId === id) this.selectedElementId = null;
        this.updateLayersPanel();
        this.updatePropertiesPanel();
        this.saveHistory();
    }
    
    clearAll() {
        if (!confirm('Clear all elements?')) return;
        this.canvas.innerHTML = '';
        this.elements = [];
        this.selectedElementId = null;
        this.nextId = 1;
        this.updateLayersPanel();
        this.updatePropertiesPanel();
        this.saveHistory();
        this.showNotification('Canvas cleared', 'success');
    }
    
    updateElementDOM(elem) {
        const dom = document.getElementById(elem.id);
        if (!dom) return;
        
        dom.style.left = `${elem.x}px`;
        dom.style.top = `${elem.y}px`;
        dom.style.width = `${elem.width}px`;
        dom.style.height = `${elem.height}px`;
        dom.style.background = elem.backgroundColor;
        dom.style.transform = `rotate(${elem.rotation}deg)`;
        dom.style.zIndex = elem.zIndex;
        dom.style.borderRadius = `${elem.borderRadius}%`;
        dom.style.opacity = elem.opacity || 1;
        
        if (elem.type === 'text') dom.textContent = elem.text;
    }
    
    updateAllElementsDOM() {
        this.elements.forEach(e => this.updateElementDOM(e));
    }
    
    rerenderAll() {
        this.canvas.innerHTML = '';
        this.elements.forEach(e => this.renderElement(e));
        if (this.selectedElementId) {
            document.getElementById(this.selectedElementId)?.classList.add('selected');
        }
    }
    
    saveHistory() {
        this.history = this.history.slice(0, this.historyIndex + 1);
        this.history.push(JSON.stringify({elements: this.elements, nextId: this.nextId}));
        if (this.history.length > this.maxHistory) this.history.shift();
        else this.historyIndex++;
        this.updateHistoryButtons();
        this.saveToLocalStorage();
    }
    
    undo() {
        if (this.historyIndex > 0) {
            this.historyIndex--;
            this.restoreHistory();
        }
    }
    
    redo() {
        if (this.historyIndex < this.history.length - 1) {
            this.historyIndex++;
            this.restoreHistory();
        }
    }
    
    restoreHistory() {
        const data = JSON.parse(this.history[this.historyIndex]);
        this.elements = data.elements;
        this.nextId = data.nextId;
        this.rerenderAll();
        this.updateLayersPanel();
        this.updatePropertiesPanel();
        this.updateHistoryButtons();
    }
    
    updateHistoryButtons() {
        document.getElementById('undo').disabled = this.historyIndex <= 0;
        document.getElementById('redo').disabled = this.historyIndex >= this.history.length - 1;
    }
    
    setZoom(z) {
        this.zoom = Math.max(this.minZoom, Math.min(z, this.maxZoom));
        this.canvasContainer.style.transform = `scale(${this.zoom})`;
        document.getElementById('zoomLevel').textContent = `${Math.round(this.zoom * 100)}%`;
    }
    
    toggleGrid() {
        this.canvas.classList.toggle('show-grid');
    }
    
    save() {
        this.saveToLocalStorage();
        this.showNotification('Layout saved!', 'success');
    }
    
    saveToLocalStorage() {
        try {
            localStorage.setItem('designEditor', JSON.stringify({
                elements: this.elements,
                nextId: this.nextId
            }));
        } catch(e) {
            this.showNotification('Error saving', 'error');
        }
    }
    
    loadFromLocalStorage() {
        try {
            const data = JSON.parse(localStorage.getItem('designEditor'));
            if (data?.elements) {
                this.elements = data.elements;
                this.nextId = data.nextId || this.elements.length + 1;
                this.rerenderAll();
                this.updateLayersPanel();
            }
        } catch(e) {}
    }
    
    exportJSON() {
        const data = {
            version: '2.0',
            timestamp: new Date().toISOString(),
            canvas: {width: this.canvas.offsetWidth, height: this.canvas.offsetHeight},
            elements: this.elements
        };
        
        const blob = new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'});
        this.download(blob, `design-${Date.now()}.json`);
        this.showNotification('JSON exported!', 'success');
    }
    
    exportHTML() {
        let html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Exported Design</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: system-ui; background: #f5f5f5; display: flex; justify-content: center; align-items: center; min-height: 100vh; padding: 20px; }
        .canvas { position: relative; width: ${this.canvas.offsetWidth}px; height: ${this.canvas.offsetHeight}px; background: white; box-shadow: 0 20px 60px rgba(0,0,0,0.3); }
        .element { position: absolute; }
        .element-text { display: flex; align-items: center; justify-content: center; padding: 16px; color: white; font-size: 16px; font-weight: 500; }
        .element-image { display: flex; align-items: center; justify-content: center; font-size: 48px; }
    </style>
</head>
<body>
    <div class="canvas">
`;
        
        [...this.elements].sort((a,b) => a.zIndex - b.zIndex).forEach(e => {
            const cls = e.type === 'text' ? ' element-text' : e.type === 'image' ? ' element-image' : '';
            const txt = e.type === 'text' ? e.text : e.type === 'image' ? '🖼️' : '';
            html += `        <div class="element${cls}" style="left:${e.x}px;top:${e.y}px;width:${e.width}px;height:${e.height}px;background:${e.backgroundColor};transform:rotate(${e.rotation}deg);border-radius:${e.borderRadius}%;opacity:${e.opacity||1};z-index:${e.zIndex}">${txt}</div>\n`;
        });
        
        html += `    </div>\n</body>\n</html>`;
        
        const blob = new Blob([html], {type: 'text/html'});
        this.download(blob, `design-${Date.now()}.html`);
        this.showNotification('HTML exported!', 'success');
    }
    
    download(blob, name) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
        URL.revokeObjectURL(url);
    }
    
    toggleTheme() {
        document.body.classList.toggle('dark-theme');
        const dark = document.body.classList.contains('dark-theme');
        document.getElementById('themeToggle').innerHTML = dark ? '☀️ Light' : '🌙 Dark';
        localStorage.setItem('darkTheme', dark);
    }
    
    showNotification(msg, type = 'success') {
        document.querySelector('.notification')?.remove();
        
        const notif = document.createElement('div');
        notif.className = `notification ${type}`;
        notif.textContent = msg;
        document.body.appendChild(notif);
        
        setTimeout(() => {
            notif.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => notif.remove(), 300);
        }, 3000);
    }
}

const editor = new DesignEditor();

if (localStorage.getItem('darkTheme') === 'true') {
    document.body.classList.add('dark-theme');
    document.getElementById('themeToggle').innerHTML = '☀️ Light';
}