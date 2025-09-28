#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
WatchETF - ETF实时分析工具启动脚本

使用方法:
    python run.py
    
或者:
    python run.py --host 0.0.0.0 --port 5000 --debug
"""

import argparse
import sys
import os
from app import app, update_data

def main():
    parser = argparse.ArgumentParser(description='WatchETF - ETF实时分析工具')
    parser.add_argument('--host', default='127.0.0.1', help='服务器地址 (默认: 127.0.0.1)')
    parser.add_argument('--port', type=int, default=5001, help='端口号 (默认: 5001)')
    parser.add_argument('--debug', action='store_true', help='启用调试模式')
    parser.add_argument('--no-auto-update', action='store_true', help='禁用自动数据更新')
    
    args = parser.parse_args()
    
    print("="*60)
    print("WatchETF - ETF实时分析工具")
    print("="*60)
    print(f"服务器地址: http://{args.host}:{args.port}")
    print(f"调试模式: {'开启' if args.debug else '关闭'}")
    print(f"自动更新: {'关闭' if args.no_auto_update else '开启'}")
    print("="*60)
    
    # 检查数据文件
    data_files = [
        'data/51030009112.ETF',
        'data/58800009112.ETF', 
        'data/pcf_159915_20250911.xml'
    ]
    
    missing_files = []
    for file_path in data_files:
        if not os.path.exists(file_path):
            missing_files.append(file_path)
    
    if missing_files:
        print("⚠️  警告: 以下数据文件缺失:")
        for file_path in missing_files:
            print(f"   - {file_path}")
        print("请确保数据文件存在于data目录中")
        print()
    
    # 初始化数据
    if not args.no_auto_update:
        print("正在初始化数据...")
        try:
            update_data()
            print("✅ 数据初始化完成")
        except Exception as e:
            print(f"❌ 数据初始化失败: {e}")
            print("程序将继续运行，但可能无法显示数据")
    
    print("\n🚀 启动Flask服务器...")
    print("按 Ctrl+C 停止服务器")
    print("="*60)
    
    try:
        app.run(
            host=args.host,
            port=args.port,
            debug=args.debug,
            threaded=True
        )
    except KeyboardInterrupt:
        print("\n\n👋 服务器已停止")
        sys.exit(0)
    except Exception as e:
        print(f"\n❌ 服务器启动失败: {e}")
        sys.exit(1)

if __name__ == '__main__':
    main()