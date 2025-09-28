class WatchETF {
    constructor() {
        this.currentETF = '沪深300';
        this.currentPage = 1;
        this.itemsPerPage = 20;
        this.data = {};
        this.indexes = {}; // 新增：缓存后端返回的指数行情
        this.refreshInterval = null;
        this.indexRefreshInterval = null; // 新增：指数专用轮询定时器
        this.prevValues = {}; // 新增：缓存上一轮的价格与涨跌幅用于对比
        this.isTrading = false;
        this.sortColumn = null;
        this.sortDirection = 'desc'; // 'asc' or 'desc'
        this._sortBound = false; // 防止重复绑定
        this.fullDataLoaded = false; // 新增：完整数据加载状态
        this.loadingFullData = false; // 新增：正在加载完整数据标志
        
        this.init();
    }
    
    init() {
        this.bindEvents();
        this.loadData();
        this.startAutoRefresh();
        this.startIndexRefresh(); // 新增：启动指数1秒刷新
    }
    
    bindEvents() {
        // 标签页切换
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const etf = e.currentTarget.dataset.etf; // 使用currentTarget更稳健
                this.switchETF(etf);
            });
        });
        
        // 手动刷新按钮
        const refreshBtn = document.getElementById('refresh-btn');
        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => {
                this.manualRefresh();
            });
        }
        
        // 列标题排序（只绑定一次）
        this.bindSortEvents();
    }
    
    bindSortEvents() {
        if (this._sortBound) return; // 避免重复绑定导致多次触发
        const table = document.querySelector('.etf-table');
        if (table) {
            // 为总市值列（第3列）添加点击事件（新增序号列后顺延）
            const marketCapHeader = table.querySelector('th:nth-child(3)');
            if (marketCapHeader) {
                marketCapHeader.style.cursor = 'pointer';
                marketCapHeader.addEventListener('click', () => {
                    this.sortBy('market_cap');
                });
            }

            // 成交额（第4列）
            const turnoverHeader = table.querySelector('th:nth-child(4)');
            if (turnoverHeader) {
                turnoverHeader.style.cursor = 'pointer';
                turnoverHeader.addEventListener('click', () => {
                    this.sortBy('turnover_yi');
                });
            }

            // 价格（第5列）
            const priceHeader = table.querySelector('th:nth-child(5)');
            if (priceHeader) {
                priceHeader.style.cursor = 'pointer';
                priceHeader.addEventListener('click', () => {
                    this.sortBy('current_price');
                });
            }

            // 涨跌幅（第6列）
            const changePctHeader = table.querySelector('th:nth-child(6)');
            if (changePctHeader) {
                changePctHeader.style.cursor = 'pointer';
                changePctHeader.addEventListener('click', () => {
                    this.sortBy('change_pct');
                });
            }

            // 个股变动（第9列）
            const dailyChangeHeader = table.querySelector('th:nth-child(9)');
            if (dailyChangeHeader) {
                dailyChangeHeader.style.cursor = 'pointer';
                dailyChangeHeader.addEventListener('click', () => {
                    this.sortBy('daily_change');
                });
            }
        }
        this._sortBound = true;
    }
    
    async loadData() {
        try {
            this.showLoading(true);
            
            const response = await fetch('/api/data?t=' + Date.now());
            const result = await response.json();
            
            if (result.success) {
                console.log('数据更新时间:', result.timestamp);
                this.data = result.data || {};
                this.indexes = result.indexes || {}; // 新增：保存指数行情
                this.isTrading = result.is_trading_hours;
                this.fullDataLoaded = result.full_data_loaded || false; // 新增：保存完整数据加载状态
                
                this.updateUI(result);
                this.updateLoadingStatus(); // 新增：更新加载状态显示
            } else {
                console.error('获取数据失败:', result);
            }
        } catch (error) {
            console.error('网络错误:', error);
            this.showError('网络连接失败，请检查网络连接');
        } finally {
            this.showLoading(false);
        }
    }
    
    async manualRefresh() {
        try {
            const btn = document.getElementById('refresh-btn');
            if (btn) {
                btn.disabled = true;
                btn.textContent = '刷新中...';
            }
            
            const response = await fetch('/api/refresh');
            const result = await response.json();
            
            if (result.success) {
                await this.loadData();
                this.showMessage('数据刷新完成', 'success');
            }
        } catch (error) {
            console.error('刷新失败:', error);
            this.showMessage('刷新失败，请重试', 'error');
        } finally {
            const btn = document.getElementById('refresh-btn');
            if (btn) {
                btn.disabled = false;
                btn.textContent = '手动刷新';
            }
        }
    }
    
    updateUI(result) {
        this.updateStatus(result);
        this.updateSummary();
        this.updateTable();
        // 更新列头指示器
        this.updateSortHeaders();
    }
    
    updateStatus(result) {
        const statusEl = document.getElementById('trading-status');
        const updateEl = document.getElementById('last-update');
        
        if (statusEl) {
            if (result.is_trading_hours) {
                statusEl.textContent = '交易中';
                statusEl.className = 'status-indicator trading';
            } else {
                statusEl.textContent = '休市';
                statusEl.className = 'status-indicator closed';
            }
        }
        
        if (updateEl && result.last_update) {
            const updateTime = new Date(result.last_update);
            updateEl.textContent = `更新时间: ${updateTime.toLocaleTimeString()}`;
        }
    }
    
    updateSummary() {
        const etfMap = {
            '上证指数': 'sz50',
            '沪深300': 'hs300',
            '中证500': 'zz500',
            '中证1000': 'zz1000',
            '科创50': 'kc50',
            '创业板': 'cyb',
            '证券公司': 'securities'  // 新增证券公司映射
        };
        
        Object.keys(etfMap).forEach(etfName => {
            const prefix = etfMap[etfName];
            const changeEl = document.getElementById(`${prefix}-change`);
            const percentEl = document.getElementById(`${prefix}-percent`);
            const priceEl = document.getElementById(`${prefix}-price`);
            
            // 优先使用后端指数行情
            const idx = this.indexes[etfName];
            if (idx) {
                const change = Number(idx.change) || 0;
                const percent = Number(idx.percent) || 0;
                const price = Number(idx.price) || 0;
                if (changeEl) changeEl.textContent = this.formatNumber(change, 2);
                if (percentEl) percentEl.textContent = this.formatPercent(percent);
                if (priceEl) priceEl.textContent = this.formatNumber(price, 2);
                const className = change >= 0 ? 'positive' : 'negative';
                if (changeEl) changeEl.className = `summary-value ${className}`;
                if (percentEl) percentEl.className = `summary-percent ${className}`;
                if (priceEl) priceEl.className = `summary-price ${className}`;
                return; // 已渲染，跳过回退逻辑
            }
            
            // 回退到聚合结果（无价格）
            if (this.data[etfName]) {
                const etfData = this.data[etfName];
                const change = etfData.total_change;
                const percent = etfData.total_change_pct;
                if (changeEl) changeEl.textContent = this.formatNumber(change, 0);
                if (percentEl) percentEl.textContent = this.formatPercent(percent);
                if (priceEl) priceEl.textContent = '--';
                const className = change >= 0 ? 'positive' : 'negative';
                if (changeEl) changeEl.className = `summary-value ${className}`;
                if (percentEl) percentEl.className = `summary-percent ${className}`;
                if (priceEl) priceEl.className = `summary-price ${className}`;
            } else {
                if (changeEl) changeEl.textContent = '--';
                if (percentEl) percentEl.textContent = '--%';
                if (priceEl) priceEl.textContent = '--';
                if (changeEl) changeEl.className = 'summary-value';
                if (percentEl) percentEl.className = 'summary-percent';
                if (priceEl) priceEl.className = 'summary-price';
            }
        });
    }
    
    updateTable() {
        const etfData = this.data[this.currentETF];
        if (!etfData) {
            this.showTableError('暂无数据');
            return;
        }
        
        const changes = etfData.changes || [];
        const totalPages = Math.ceil(changes.length / this.itemsPerPage);
        
        // 使用聚合指标显示：昨日市值、当日变动、涨跌幅
        const totalPrevValue = Number(etfData.total_prev_value) || 0;
        const totalChange = Number(etfData.total_change) || 0;
        const changePct = (typeof etfData.total_change_pct === 'number') ? etfData.total_change_pct : (totalPrevValue > 0 ? (totalChange / totalPrevValue * 100) : 0);
        
        const stockCountEl = document.getElementById('stock-count');
        if (stockCountEl) {
            // 统计涨跌家数（基于当前ETF的全部成分股，不随分页变化）
            let up = 0, flat = 0, down = 0;
            const EPS = 1e-8;
            changes.forEach(s => {
                const cp = Number(s.current_price);
                const pc = Number(s.prev_close);
                if (!isFinite(cp) || !isFinite(pc)) return;
                const delta = cp - pc;
                if (delta > EPS) up++;
                else if (delta < -EPS) down++;
                else flat++;
            });

            // 计算平均/中位涨幅（基于全部成分股）
            const pcts = [];
            changes.forEach(s => {
                const cp = Number(s.current_price);
                const pc = Number(s.prev_close);
                if (!isFinite(cp) || !isFinite(pc) || pc <= 0) return;
                pcts.push(((cp - pc) / pc) * 100);
            });
            let avgText = '--', medianText = '--';
            if (pcts.length > 0) {
                const sum = pcts.reduce((a, b) => a + b, 0);
                const avg = sum / pcts.length;
                const sorted = pcts.slice().sort((a, b) => a - b);
                const mid = Math.floor(sorted.length / 2);
                const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
                avgText = `${this.formatNumber(avg, 2)}%`;
                medianText = `${this.formatNumber(median, 2)}%`;
            }

            // 使用彩色HTML展示涨跌家数 + 平均/中位
            stockCountEl.innerHTML = `股票数量: ${changes.length}，昨日市值: ${this.formatNumber(totalPrevValue, 0)}，当日变动: ${this.formatNumber(totalChange, 0)}，涨跌幅: ${this.formatNumber(changePct, 2)}%，涨跌家数: <span class="count-up">涨${up}</span>/<span class="count-flat">平${flat}</span>/<span class="count-down">跌${down}</span>，平均:${avgText} 中位:${medianText}`;
        }
        
        // 更新分页
        this.updatePagination(totalPages);
        
        // 更新表格内容
        this.updateTableContent(changes);
    }
    
    updateTableContent(changes) {
        const tbody = document.getElementById('table-body');
        
        // 新增：生成稳定key并记录变化方向
        const safeKey = (str) => (str || '').toString().replace(/[^a-zA-Z0-9\u4e00-\u9fa5]+/g, '_');
        const priceDirMap = {};
        const pctDirMap = {};
        
        // 对数据进行排序
        let sortedChanges = [...changes];
        if (this.sortColumn) {
            sortedChanges.sort((a, b) => {
                let aValue = a[this.sortColumn];
                let bValue = b[this.sortColumn];
                
                // 确保数值比较
                if (typeof aValue === 'string') aValue = parseFloat(aValue) || 0;
                if (typeof bValue === 'string') bValue = parseFloat(bValue) || 0;
                
                if (this.sortDirection === 'asc') {
                    return aValue - bValue;
                } else {
                    return bValue - aValue;
                }
            });
        }
        
        const startIndex = (this.currentPage - 1) * this.itemsPerPage;
        const endIndex = startIndex + this.itemsPerPage;
        const pageData = sortedChanges.slice(startIndex, endIndex);
        
        if (pageData.length === 0) {
            if (tbody) tbody.innerHTML = '<tr><td colspan="10" class="loading">暂无数据</td></tr>';
            return;
        }
        
        if (tbody) {
            tbody.innerHTML = pageData.map((stock, i) => {
                const changeClass = stock.change_pct >= 0 ? 'positive' : 'negative';
                const contributionClass = stock.contribution_pct >= 0 ? 'positive' : 'negative';
                const dailyChangeAmount = stock.current_price - stock.prev_close;
                const rowIndex = startIndex + i + 1; // 序号（全局序号）
                
                // 新增：计算变化方向（较上一轮）
                const key = safeKey(stock.name);
                const prev = this.prevValues[key];
                let priceDir = 'same';
                let pctDir = 'same';
                if (prev) {
                    const curPrice = Number(stock.current_price);
                    const prevPrice = Number(prev.price);
                    if (!isNaN(curPrice) && !isNaN(prevPrice)) {
                        if (curPrice > prevPrice) priceDir = 'up';
                        else if (curPrice < prevPrice) priceDir = 'down';
                    }
                    const curPct = Number(stock.change_pct);
                    const prevPct = Number(prev.pct);
                    if (!isNaN(curPct) && !isNaN(prevPct)) {
                        if (curPct > prevPct) pctDir = 'up';
                        else if (curPct < prevPct) pctDir = 'down';
                    }
                }
                priceDirMap[key] = priceDir;
                pctDirMap[key] = pctDir;
                
                return `
                    <tr data-stock-key="${key}">
                        <td class="number">${rowIndex}</td>
                        <td class="stock-name" title="${stock.name}">
                            <div class="name">${stock.name}</div>
                            <div class="code">${stock.code || ''}</div>
                        </td>
                        <td class="number">${this.formatMarketCap(stock.market_cap)}</td>
                        <td class="number">${this.formatNumber(stock.turnover_yi, 0)}</td>
                        <td class="number">${this.formatNumber(stock.current_price, 2)}</td>
                        <td class="number ${changeClass}">${this.formatPercent(stock.change_pct)}</td>
                        <td class="number ${changeClass}">${this.formatNumber(dailyChangeAmount, 2)}</td>
                        <td class="number">${this.formatNumber(stock.shares, 0)}</td>
                        <td class="number ${changeClass}">${this.formatNumber(stock.daily_change, 0)}</td>
                        <td class="number ${contributionClass}">${this.formatPercent(stock.contribution_pct)}</td>
                    </tr>
                `;
            }).join('');
            
            // 新增：只在数值变化时给价格(第5列)与涨跌幅(第6列)添加动画类（新增两列后顺延）
            pageData.forEach(stock => {
                const key = safeKey(stock.name);
                const row = tbody.querySelector(`tr[data-stock-key="${key}"]`);
                if (!row) return;
                const priceCell = row.querySelector('td:nth-child(5)');
                const pctCell = row.querySelector('td:nth-child(6)');
                if (priceCell) {
                    if (priceDirMap[key] === 'up') priceCell.classList.add('tick-up');
                    else if (priceDirMap[key] === 'down') priceCell.classList.add('tick-down');
                }
                if (pctCell) {
                    if (pctDirMap[key] === 'up') pctCell.classList.add('tick-up');
                    else if (pctDirMap[key] === 'down') pctCell.classList.add('tick-down');
                }
                // 更新缓存
                this.prevValues[key] = { price: Number(stock.current_price), pct: Number(stock.change_pct) };
            });
        }
    }
    
    updatePagination(totalPages) {
        const paginationEl = document.getElementById('pagination');
        if (!paginationEl) return;
        paginationEl.innerHTML = this.generatePageButtons(totalPages);
        
        // 添加分页按钮事件
        paginationEl.querySelectorAll('.page-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const page = parseInt(btn.dataset.page, 10);
                this.goToPage(page);
            });
        });
    }
    
    generatePageButtons(totalPages) {
        const current = this.currentPage;
        const pages = [];
        
        const addBtn = (p, text = null) => {
            const label = text || p;
            const active = p === current ? 'active' : '';
            return `<button class="page-btn ${active}" data-page="${p}">${label}</button>`;
        };
        
        if (totalPages <= 7) {
            for (let i = 1; i <= totalPages; i++) {
                pages.push(addBtn(i));
            }
        } else {
            pages.push(addBtn(1));
            if (current > 4) pages.push('<span class="ellipsis">...</span>');
            const start = Math.max(2, current - 2);
            const end = Math.min(totalPages - 1, current + 2);
            for (let i = start; i <= end; i++) pages.push(addBtn(i));
            if (current < totalPages - 3) pages.push('<span class="ellipsis">...</span>');
            pages.push(addBtn(totalPages));
        }
        return pages.join('');
    }
    
    goToPage(page) {
        this.currentPage = page;
        this.updateTable();
        this.updateSortHeaders();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    
    switchETF(etfName) {
        // 同步更新选中态
        document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
        const activeBtn = document.querySelector(`.tab-btn[data-etf="${etfName}"]`);
        if (activeBtn) activeBtn.classList.add('active');
        
        this.currentETF = etfName;
        this.currentPage = 1;
        this.updateTable();
        this.updateSortHeaders();
    }
    
    sortBy(column) {
        if (this.sortColumn === column) {
            this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
        } else {
            this.sortColumn = column;
            this.sortDirection = 'desc'; // 默认降序
        }
        this.updateTable();
        this.updateSortHeaders();
    }
    
    updateSortHeaders() {
        const table = document.querySelector('.etf-table');
        if (!table) return;
        
        const headers = table.querySelectorAll('th');
        headers.forEach((header, index) => {
            const arrow = header.querySelector('.sort-arrow');
            if (!arrow) return;
            // 清空
            arrow.textContent = '';
        });

        // 高亮当前排序列并显示箭头
        headers.forEach((header, index) => {
            const match =
                (index === 2 && this.sortColumn === 'market_cap') ||
                (index === 3 && this.sortColumn === 'turnover_yi') ||
                (index === 4 && this.sortColumn === 'current_price') ||
                (index === 5 && this.sortColumn === 'change_pct') ||
                (index === 8 && this.sortColumn === 'daily_change');

            if (match) {
                const arrowEl = headers[index].querySelector('.sort-arrow');
                if (arrowEl) arrowEl.textContent = this.sortDirection === 'asc' ? '▲' : '▼';
            }
        });
    }
    
    startAutoRefresh() {
        // 清理旧定时器并每3秒拉取一次数据
        if (this.refreshInterval) clearInterval(this.refreshInterval);
        this.refreshInterval = setInterval(() => this.loadData(), 3000);
    }

    // 新增：仅拉取指数数据，用于1秒刷新顶部指数区
    async loadIndexes() {
        try {
            const resp = await fetch('/api/indexes?t=' + Date.now());
            const json = await resp.json();
            if (json && json.success) {
                this.indexes = json.indexes || {};
                this.updateSummary();
            }
        } catch (e) {
            // 静默失败，避免频繁提示
            console.debug('loadIndexes error:', e);
        }
    }

    // 新增：指数1秒轮询
    startIndexRefresh() {
        if (this.indexRefreshInterval) clearInterval(this.indexRefreshInterval);
        // 立即拉取一次
        this.loadIndexes();
        this.indexRefreshInterval = setInterval(() => this.loadIndexes(), 1000);
    }
    
    showLoading(show) {
        const overlay = document.getElementById('loading-overlay');
        if (!overlay) return; // 若模板无该元素则安全返回
        overlay.style.display = show ? 'flex' : 'none';
    }
    
    showTableError(message) {
        const tbody = document.getElementById('table-body');
        if (tbody) tbody.innerHTML = `<tr><td colspan="10" class="loading">${message}</td></tr>`;
    }
    
    showMessage(message, type = 'info') {
        const msgEl = document.createElement('div');
        msgEl.className = `message ${type}`;
        msgEl.textContent = message;
        document.body.appendChild(msgEl);
        setTimeout(() => msgEl.classList.add('show'), 10);
        setTimeout(() => {
            msgEl.classList.remove('show');
            setTimeout(() => msgEl.remove(), 300);
        }, 1500);
    }
    
    showError(message) {
        this.showMessage(message, 'error');
    }
    
    formatNumber(num, decimals = 2) {
        if (num === null || num === undefined || isNaN(num)) return '--';
        return Number(num).toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    }
    
    formatPercent(num) {
        if (num === null || num === undefined || isNaN(num)) return '--%';
        const fixed = Number(num).toFixed(2);
        return `${fixed}%`;
    }
    
    formatMarketCap(num) {
        if (num === null || num === undefined || isNaN(num)) return '--';
        // 将市值转换为"亿"单位显示，保留0位小数
        return (Number(num) / 1e8).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    }
    
    updateLoadingStatus() {
        // 如果还没有加载完整数据，显示提示信息
        if (!this.fullDataLoaded && !this.loadingFullData) {
            this.showMessage('快速启动模式：已显示沪深300数据，其他ETF数据正在后台加载中...', 'info');
        } else if (this.fullDataLoaded && !this.loadingFullData) {
            // 完整数据加载完成后，清除提示信息
            const messageEl = document.querySelector('.message');
            if (messageEl && messageEl.textContent.includes('快速启动模式')) {
                messageEl.style.display = 'none';
            }
        }
    }
    
    async loadFullDataManually() {
        if (this.fullDataLoaded || this.loadingFullData) return;
        
        try {
            this.loadingFullData = true;
            this.showMessage('正在加载完整ETF数据，请稍候...', 'info');
            
            const response = await fetch('/api/load_full');
            const result = await response.json();
            
            if (result.success) {
                this.fullDataLoaded = result.full_data_loaded;
                await this.loadData(); // 重新加载数据
                this.showMessage('所有ETF数据加载完成！', 'success');
            }
        } catch (error) {
            console.error('加载完整数据失败:', error);
            this.showMessage('加载完整数据失败，请重试', 'error');
        } finally {
            this.loadingFullData = false;
        }
    }
}

let watchETF;

document.addEventListener('DOMContentLoaded', () => {
    watchETF = new WatchETF();
});

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && watchETF) {
        watchETF.loadData();
        watchETF.loadIndexes(); // 新增：页面从隐藏到可见时立刻刷新指数
    }
});