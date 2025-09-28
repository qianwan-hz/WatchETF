from flask import Flask, render_template, jsonify
from datetime import datetime, time
import threading
import time as time_module
from stock_analyzer import StockAnalyzer
import requests

app = Flask(__name__)
app.config['SECRET_KEY'] = 'your-secret-key-here'

# 全局变量存储分析结果
analysis_results = {}
last_update_time = None
analyzer = StockAnalyzer()
# 新增：存储六大指数行情
indexes_data = {}
# 新增：启动模式标志
is_quick_start = True
full_data_loaded = False


def is_trading_hours():
    """判断是否在交易时间内"""
    now = datetime.now()
    current_time = now.time()
    
    # 交易日判断（简化版，实际应考虑节假日）
    if now.weekday() >= 5:  # 周六周日
        return False
    
    # 交易时间：9:30-11:30, 13:00-15:00
    morning_start = time(9, 30)
    morning_end = time(11, 30)
    afternoon_start = time(13, 0)
    afternoon_end = time(15, 0)
    
    return (morning_start <= current_time <= morning_end) or \
           (afternoon_start <= current_time <= afternoon_end)


def fetch_cn_indexes():
    """从腾讯行情获取上证/沪深300/中证500/中证1000/科创50/创业板/证券公司的当前价、涨跌额、涨跌幅"""
    url = 'https://qt.gtimg.cn/q=sh000001,sh000300,sh000905,sh000852,sh000688,sz399006,sz399975'
    mapping = {
        'v_sh000001': '上证指数',
        'v_sh000300': '沪深300',
        'v_sh000905': '中证500',
        'v_sh000852': '中证1000',
        'v_sh000688': '科创50',
        'v_sz399006': '创业板',  # 返回名为"创业板指"，前端使用"创业板"
        'v_sz399975': '证券公司',  # 新增证券公司指数
    }
    results = {}
    try:
        resp = requests.get(url, timeout=5)
        # 腾讯接口采用 gbk 编码
        resp.encoding = 'gbk'
        text = resp.text
        for line in text.split('\n'):
            line = line.strip()
            if not line:
                continue
            if '="' not in line:
                continue
            try:
                var, rest = line.split('=', 1)
                key = var.strip()
                data_str = rest.split('"', 1)[1].rsplit('"', 1)[0]
                parts = data_str.split('~')
                # 参考腾讯返回格式：第4位为当前价，第5位为昨收价
                price = float(parts[3]) if len(parts) > 3 and parts[3] else 0.0
                prev_close = float(parts[4]) if len(parts) > 4 and parts[4] else 0.0
                change = price - prev_close if prev_close else 0.0
                percent = (change / prev_close * 100) if prev_close else 0.0
                name = mapping.get(key, parts[1] if len(parts) > 1 else key)
                results[name] = {
                    'price': price,
                    'change': change,
                    'percent': percent
                }
            except Exception:
                continue
    except Exception as e:
        print(f"获取A股指数失败: {e}")
    return results


def update_data():
    """更新ETF数据"""
    global analysis_results, last_update_time, indexes_data, is_quick_start, full_data_loaded
    
    try:
        if is_quick_start and not full_data_loaded:
            print(f"[{datetime.now()}] 快速启动模式：只加载沪深300...")
            results = analyzer.run_quick_analysis()
        else:
            print(f"[{datetime.now()}] 完整模式：加载所有ETF数据...")
            results = analyzer.run_analysis()
            full_data_loaded = True
            
        # 同步刷新指数数据
        indexes_data = fetch_cn_indexes()
        analysis_results = results
        last_update_time = datetime.now()
        print(f"[{datetime.now()}] 数据更新完成")
    except Exception as e:
        print(f"[{datetime.now()}] 数据更新失败: {e}")


def load_full_data():
    """加载完整ETF数据"""
    global is_quick_start, full_data_loaded
    is_quick_start = False
    update_data()


def background_updater():
    """后台数据更新线程"""
    global is_quick_start
    
    # 首次启动使用快速模式
    update_data()
    
    # 5秒后开始加载完整数据
    time_module.sleep(5)
    if is_quick_start:
        print("开始加载完整ETF数据...")
        load_full_data()
    
    # 后续每5秒更新一次
    while True:
        time_module.sleep(5)
        update_data()


@app.route('/')
def index():
    """主页"""
    return render_template('index.html')


@app.route('/api/data')
def get_data():
    """获取ETF分析数据API"""
    global analysis_results, last_update_time, indexes_data, full_data_loaded
    
    return jsonify({
        'success': True,
        'data': analysis_results,
        'indexes': indexes_data,  # 新增：返回指数行情
        'full_data_loaded': full_data_loaded,  # 新增：返回完整数据加载状态
        'last_update': last_update_time.isoformat() if last_update_time else None,
        'is_trading_hours': is_trading_hours(),
        'timestamp': datetime.now().isoformat()
    })


@app.route('/api/refresh')
def refresh_data():
    """手动刷新数据API"""
    update_data()
    return jsonify({
        'success': True,
        'message': '数据刷新完成',
        'timestamp': datetime.now().isoformat()
    })


@app.route('/api/load_full')
def load_full_data_api():
    """手动加载完整数据API"""
    load_full_data()
    return jsonify({
        'success': True,
        'message': '完整数据加载完成',
        'full_data_loaded': full_data_loaded,
        'timestamp': datetime.now().isoformat()
    })


# 新增：指数专用快速接口（每次请求现拉现取），用于1秒级刷新
@app.route('/api/indexes')
def get_indexes():
    try:
        data = fetch_cn_indexes()
        return jsonify({
            'success': True,
            'indexes': data,
            'timestamp': datetime.now().isoformat()
        })
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


if __name__ == '__main__':
    # 启动时先更新一次数据
    update_data()
    
    # 启动后台更新线程
    updater_thread = threading.Thread(target=background_updater, daemon=True)
    updater_thread.start()
    
    # 启动Flask应用
    app.run(host='0.0.0.0', port=5001, debug=True, threaded=True)