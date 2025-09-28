import requests
import pandas as pd
from datetime import datetime
import time
import random
import xml.etree.ElementTree as ET
import os

class StockAnalyzer:
    def __init__(self):
        self.etf_data = {
            '上证指数': {'file': 'data/51021009122.ETF'},
            '沪深300': {'file': 'data/51030009112.ETF'},
            '中证500': {'file': 'data/51050009122.ETF'},
            '中证1000': {'file': 'data/51210009122.ETF'},
            '科创50': {'file': 'data/58800009112.ETF'},
            '创业板': {'file': 'data/pcf_159915_20250911.xml'},
            '证券公司': {'file': 'data/51288009192.ETF'}  # 新增证券公司ETF
        }
        
        # 快速启动模式，只加载沪深300
        self.quick_start_etfs = ['沪深300']
        
    def parse_etf_file(self, filename):
        """解析ETF文件"""
        stocks = []
        
        try:
            if filename.endswith('.xml'):
                # XML格式解析
                tree = ET.parse(filename)
                root = tree.getroot()
                
                for component in root.findall('.//{http://ts.szse.cn/Fund}Component'):
                    code_elem = component.find('.//{http://ts.szse.cn/Fund}UnderlyingSecurityID')
                    name_elem = component.find('.//{http://ts.szse.cn/Fund}UnderlyingSymbol')
                    share_elem = component.find('.//{http://ts.szse.cn/Fund}ComponentShare')
                    
                    if code_elem is not None and name_elem is not None and share_elem is not None:
                        code = code_elem.text.strip()
                        name = name_elem.text.strip()
                        share_count = float(share_elem.text.strip())
                        
                        # 转换股票代码格式
                        if code.startswith('00') or code.startswith('30'):
                            formatted_code = code + '.SZ'
                        elif code.startswith('60') or code.startswith('68') or code.startswith('90'):
                            formatted_code = code + '.SH'
                        else:
                            formatted_code = code
                        
                        stocks.append({
                            'code': formatted_code,
                            'name': name,
                            'weight': 1.0,
                            'shares': share_count
                        })
            else:
                # ETF格式解析
                with open(filename, 'r', encoding='utf-8') as f:
                    lines = f.readlines()
                
                # 查找TAGTAG标记，从该行开始解析股票数据
                start_parsing = False
                for line in lines:
                    line = line.strip()
                    if not line:
                        continue
                    
                    if line == 'TAGTAG':
                        start_parsing = True
                        continue
                    
                    if not start_parsing:
                        continue
                    
                    # 解析管道分隔的数据格式
                    if '|' in line:
                        parts = line.split('|')
                        if len(parts) >= 3:
                            code = parts[0].strip()
                            name = parts[1].strip()
                            shares_str = parts[2].strip()
                            
                            try:
                                shares = int(shares_str)
                            except:
                                shares = 0
                            
                            if code and name and shares >= 0:
                                # 转换股票代码格式
                                if code.startswith('00') or code.startswith('30'):
                                    formatted_code = code + '.SZ'
                                elif code.startswith('60') or code.startswith('68') or code.startswith('90'):
                                    formatted_code = code + '.SH'
                                else:
                                    formatted_code = code
                                
                                stocks.append({
                                    'code': formatted_code,
                                    'name': name,
                                    'weight': 1.0,
                                    'shares': shares
                                })
                    else:
                        # 兼容原有的制表符分隔格式
                        parts = line.split('\t')
                        if len(parts) >= 3:
                            code = parts[0].strip()
                            name = parts[1].strip()
                            try:
                                weight = float(parts[2].strip())
                            except:
                                weight = 1.0
                            
                            # 转换股票代码格式
                            if code.startswith('00') or code.startswith('30'):
                                formatted_code = code + '.SZ'
                            elif code.startswith('60') or code.startswith('68') or code.startswith('90'):
                                formatted_code = code + '.SH'
                            else:
                                formatted_code = code
                            
                            stocks.append({
                                'code': formatted_code,
                                'name': name,
                                'weight': weight,
                                'shares': weight * 10000  # 估算股数
                            })
        
        except Exception as e:
            print(f"解析文件 {filename} 时出错: {e}")
        
        return stocks
    
    def fetch_stock_prices(self, stock_codes):
        """获取股票实时价格"""
        prices = {}
        batch_size = 50
        
        for i in range(0, len(stock_codes), batch_size):
            batch = stock_codes[i:i + batch_size]
            
            # 构建请求URL - 修复股票代码前缀
            formatted_codes = []
            for code in batch:
                # 移除后缀获取纯代码
                clean_code = code.replace('.SZ', '').replace('.SH', '')
                if clean_code.startswith('6'):
                    formatted_codes.append(f'sh{clean_code}')
                else:
                    formatted_codes.append(f'sz{clean_code}')
            
            codes_str = ','.join(formatted_codes)
            url = f'https://qt.gtimg.cn/q={codes_str}'
            
            try:
                response = requests.get(url, timeout=10)
                response.encoding = 'gbk'
                
                if response.status_code == 200:
                    lines = response.text.strip().split('\n')
                    
                    for j, line in enumerate(lines):
                        if '="' in line and '~' in line:
                            try:
                                # 解析返回数据
                                data_part = line.split('="')[1].split('";')[0]
                                fields = data_part.split('~')
                                
                                if len(fields) >= 46:
                                    code = batch[j]
                                    name = fields[1]
                                    current_price = float(fields[3]) if fields[3] else 0
                                    prev_close = float(fields[4]) if fields[4] else 0
                                    # 总市值在第46个字段（索引45）
                                    market_cap = float(fields[45]) if len(fields) > 45 and fields[45] else 0
                                    # 成交额在第38个字段（索引37），单位：万元；需转换为元
                                    turnover_wan = float(fields[37]) if len(fields) > 37 and fields[37] else 0
                                    turnover = turnover_wan * 10000
                                    
                                    if current_price > 0 and prev_close > 0:
                                        daily_change = current_price - prev_close
                                        change_pct = (daily_change / prev_close) * 100
                                        
                                        prices[code] = {
                                            'name': name,
                                            'current_price': current_price,
                                            'prev_close': prev_close,
                                            'daily_change': daily_change,
                                            'change_pct': change_pct,
                                            'market_cap': market_cap * 100000000,  # 转换为元（API返回亿元）
                                            'turnover': turnover  # 元
                                        }
                            except (ValueError, IndexError) as e:
                                continue
                
                # 添加延迟避免请求过快
                time.sleep(0.1)
                
            except Exception as e:
                print(f"获取价格数据时出错: {e}")
                continue
        
        return prices
    
    def calculate_portfolio_changes(self, stocks, prices):
        """计算投资组合变动"""
        changes = []
        total_change = 0
        total_prev_value = 0
        
        # 第一遍遍历：计算所有股票的变动金额总和
        for stock in stocks:
            code = stock['code']
            if code in prices:
                price_info = prices[code]
                shares = stock['shares']
                
                # 计算该股票的变动金额
                stock_change = price_info['daily_change'] * shares
                stock_prev_value = price_info['prev_close'] * shares
                
                total_change += stock_change
                total_prev_value += stock_prev_value
        
        # 第二遍遍历：计算贡献度
        for stock in stocks:
            code = stock['code']
            if code in prices:
                price_info = prices[code]
                shares = stock['shares']
                
                # 计算该股票的变动金额
                stock_change = price_info['daily_change'] * shares
                
                # 计算对ETF的贡献度：单个股票的价格变动/所有股票的价格变动之和
                if total_change != 0:
                    contribution_pct = (stock_change / total_change) * 100
                else:
                    contribution_pct = 0
                
                changes.append({
                    'code': code,
                    'name': price_info['name'],
                    'current_price': price_info['current_price'],
                    'prev_close': price_info['prev_close'],
                    'daily_change': stock_change,
                    'change_pct': price_info['change_pct'],
                    'contribution_pct': contribution_pct,
                    'shares': shares,
                    'market_cap': price_info.get('market_cap', 0),
                    'turnover_yi': price_info.get('turnover', 0) / 100000000
                })
        
        # 按个股变动降序排列
        changes.sort(key=lambda x: x['daily_change'], reverse=True)
        
        # 计算总体变动百分比
        total_change_pct = (total_change / total_prev_value * 100) if total_prev_value > 0 else 0
        
        return changes, total_change, total_prev_value, total_change_pct
    
    def run_quick_analysis(self):
        """快速分析模式 - 只分析沪深300"""
        print("快速启动模式：只分析沪深300...")
        
        # 1. 只解析沪深300 ETF文件
        quick_etf_data = {}
        for etf_name in self.quick_start_etfs:
            if etf_name in self.etf_data:
                etf_info = self.etf_data[etf_name].copy()
                if os.path.exists(etf_info['file']):
                    stocks = self.parse_etf_file(etf_info['file'])
                    etf_info['stocks'] = stocks
                    quick_etf_data[etf_name] = etf_info
                    print(f"解析 {etf_name}: {len(stocks)} 只股票")
                else:
                    print(f"文件不存在: {etf_info['file']}")
                    etf_info['stocks'] = []
                    quick_etf_data[etf_name] = etf_info
        
        # 2. 获取沪深300股票代码
        all_codes = set()
        for etf_info in quick_etf_data.values():
            for stock in etf_info['stocks']:
                all_codes.add(stock['code'])
        
        print(f"获取 {len(all_codes)} 只股票的实时价格...")
        prices = self.fetch_stock_prices(list(all_codes))
        print(f"成功获取 {len(prices)} 只股票的价格数据")
        
        # 3. 计算投资组合变动
        results = {}
        for etf_name, etf_info in quick_etf_data.items():
            if etf_info['stocks']:
                changes, total_change, total_prev_value, total_change_pct = self.calculate_portfolio_changes(
                    etf_info['stocks'], prices
                )
                results[etf_name] = {
                    'changes': changes,
                    'total_change': total_change,
                    'total_prev_value': total_prev_value,
                    'total_change_pct': total_change_pct,
                    'stock_count': len(changes)
                }
                print(f"{etf_name}: 总变动 {total_change:+,.0f}元 ({len(changes)}只股票)")
        
        return results
    
    def run_analysis(self):
        """运行分析"""
        print("开始分析ETF股票数据...")
        
        # 1. 解析ETF文件
        for etf_name, etf_info in self.etf_data.items():
            if os.path.exists(etf_info['file']):
                stocks = self.parse_etf_file(etf_info['file'])
                etf_info['stocks'] = stocks
                print(f"解析 {etf_name}: {len(stocks)} 只股票")
            else:
                print(f"文件不存在: {etf_info['file']}")
                etf_info['stocks'] = []
        
        # 2. 获取所有股票代码
        all_codes = set()
        for etf_info in self.etf_data.values():
            for stock in etf_info['stocks']:
                all_codes.add(stock['code'])
        
        print(f"获取 {len(all_codes)} 只股票的实时价格...")
        prices = self.fetch_stock_prices(list(all_codes))
        print(f"成功获取 {len(prices)} 只股票的价格数据")
        
        # 3. 计算投资组合变动
        results = {}
        for etf_name, etf_info in self.etf_data.items():
            if etf_info['stocks']:
                changes, total_change, total_prev_value, total_change_pct = self.calculate_portfolio_changes(
                    etf_info['stocks'], prices
                )
                results[etf_name] = {
                    'changes': changes,
                    'total_change': total_change,
                    'total_prev_value': total_prev_value,
                    'total_change_pct': total_change_pct,
                    'stock_count': len(changes)
                }
                print(f"{etf_name}: 总变动 {total_change:+,.0f}元 ({len(changes)}只股票)")
        
        return results