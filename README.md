# WatchETF - ETF实时分析工具

基于Flask的ETF股票实时分析Web应用，支持沪深300、科创50、创业板ETF的实时数据监控和分析。

## 功能特性

### 🔥 核心功能
- **实时数据监控**：交易时间每5秒自动刷新数据
- **多ETF支持**：沪深300(281只)、科创50(50只)、创业板(100只)
- **智能分页**：大数据量时自动分页显示，支持省略号导航
- **响应式设计**：完美适配桌面和移动设备

### 📊 数据分析
- **投资组合分析**：计算每只股票对ETF的贡献度
- **实时价格**：集成腾讯股票API获取实时股价
- **涨跌统计**：直观显示个股和ETF整体表现
- **权重计算**：基于申赎清单的精确权重

### 🎨 用户界面
- **现代化设计**：渐变背景、毛玻璃效果、流畅动画
- **交互体验**：标签页切换、分页导航、手动刷新
- **状态指示**：交易状态、更新时间、数据加载状态
- **颜色编码**：红涨绿跌，符合中国股市习惯

## 快速开始

### 环境要求
- Python 3.7+
- 稳定的网络连接（用于获取实时数据）

### 安装步骤

1. **克隆项目**
   ```bash
   git clone https://github.com/yourusername/WatchETF.git
   cd WatchETF
   ```

2. **安装依赖**
   ```bash
   pip install -r requirements.txt
   ```

3. **准备数据文件**
   
   将ETF申赎清单文件放置在`data/`目录中：
   - `data/51030009112.ETF` - 沪深300 ETF
   - `data/58800009112.ETF` - 科创50 ETF
   - `data/pcf_159915_20250911.xml` - 创业板ETF

4. **启动应用**
   ```bash
   python run.py
   ```
   
   或使用自定义参数：
   ```bash
   python run.py --host 0.0.0.0 --port 8080 --debug
   ```

5. **访问应用**
   
   打开浏览器访问：http://localhost:5000

## 使用说明

### 主界面
- **状态栏**：显示交易状态（交易中/休市）和最后更新时间
- **汇总区域**：显示三个ETF的总体表现
- **标签页**：切换不同ETF的详细数据
- **数据表格**：显示个股详细信息，支持分页浏览

### 自动刷新机制
- **交易时间**：每5秒自动刷新数据
- **非交易时间**：每分钟检查交易状态
- **页面切换**：页面重新显示时立即更新数据

### 交易时间判断
- **交易日**：周一至周五（不包含节假日）
- **交易时段**：
  - 上午：09:30 - 11:30
  - 下午：13:00 - 15:00

## 项目结构

```
WatchETF/
├── app.py                 # Flask主应用
├── stock_analyzer.py      # ETF数据分析模块
├── run.py                # 启动脚本
├── requirements.txt       # Python依赖
├── README.md             # 项目说明
├── data/                 # ETF数据文件目录
│   ├── 51030009112.ETF
│   ├── 58800009112.ETF
│   └── pcf_159915_20250911.xml
├── templates/            # HTML模板
│   └── index.html
└── static/              # 静态资源
    ├── css/
    │   └── style.css
    └── js/
        └── app.js
```

## API接口

### GET /api/data
获取ETF分析数据

**响应示例：**
```json
{
  "success": true,
  "data": {
    "沪深300": {
      "changes": [...],
      "total_change": 95219.0,
      "total_change_pct": 1.23,
      "stock_count": 281
    }
  },
  "last_update": "2024-01-01T10:30:00",
  "is_trading_hours": true,
  "timestamp": "2024-01-01T10:30:05"
}
```

### GET /api/refresh
手动刷新数据

**响应示例：**
```json
{
  "success": true,
  "message": "数据刷新完成",
  "timestamp": "2024-01-01T10:30:05"
}
```

## 配置选项

### 启动参数
- `--host`: 服务器地址（默认：127.0.0.1）
- `--port`: 端口号（默认：5000）
- `--debug`: 启用调试模式
- `--no-auto-update`: 禁用自动数据更新

### 自定义配置
可以在`app.py`中修改以下配置：
- 刷新间隔时间
- 每页显示数量
- 交易时间设置
- ETF数据文件路径

## 技术栈

- **后端**：Flask + Python
- **前端**：HTML5 + CSS3 + JavaScript (ES6+)
- **数据源**：腾讯股票API
- **样式**：响应式设计 + CSS动画
- **架构**：RESTful API + AJAX

## 性能优化

- **批量请求**：股票价格批量获取，减少API调用
- **智能刷新**：根据交易状态调整刷新频率
- **分页显示**：大数据量时分页加载，提升性能
- **缓存机制**：避免重复计算和请求

## 故障排除

### 常见问题

1. **数据无法加载**
   - 检查网络连接
   - 确认数据文件存在
   - 查看控制台错误信息

2. **页面显示异常**
   - 清除浏览器缓存
   - 检查JavaScript控制台错误
   - 确认静态文件路径正确

3. **自动刷新不工作**
   - 检查交易时间判断逻辑
   - 确认后台线程正常运行
   - 查看服务器日志

### 调试模式
启用调试模式获取详细错误信息：
```bash
python run.py --debug
```

## 开发计划

### 即将推出
- [ ] 历史数据图表
- [ ] 自定义预警功能
- [ ] 数据导出功能
- [ ] 更多ETF支持

### 长期规划
- [ ] 用户账户系统
- [ ] 投资组合管理
- [ ] 移动端APP
- [ ] 实时推送通知

## 🤝 贡献指南

我们欢迎所有形式的贡献！

### 如何贡献
1. Fork 本项目
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 开启 Pull Request

### 报告问题
- 使用 [Issues](https://github.com/yourusername/WatchETF/issues) 报告bug
- 提供详细的复现步骤和环境信息
- 建议新功能或改进

### 开发环境
```bash
# 安装开发依赖
pip install -r requirements.txt

# 运行测试
python -m pytest

# 启动开发服务器
python app.py
```

## 📄 许可证

本项目采用 MIT 许可证 - 详见 [LICENSE](LICENSE) 文件

## 🙏 致谢

- 感谢腾讯股票API提供实时数据支持
- 感谢所有贡献者的努力

## 📞 联系方式

- 项目主页：https://github.com/yourusername/WatchETF
- 问题反馈：https://github.com/yourusername/WatchETF/issues

---

**WatchETF** - 让ETF投资更智能 🚀

如果这个项目对你有帮助，请给个 ⭐️ Star！