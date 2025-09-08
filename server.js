const express = require('express');
const bodyParser = require('body-parser');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const moment = require('moment');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3000;

const FEISHU_WEBHOOK = process.env.FEISHU_WEBHOOK || 'https://open.feishu.cn/open-apis/bot/v2/hook/26c84e29-d055-4c6b-af59-2959dbc0455f';
const ENABLE_FEISHU_NOTIFY = process.env.ENABLE_FEISHU_NOTIFY !== 'false';

app.use(bodyParser.json());
app.use(express.static('public'));

const db = new sqlite3.Database('./sms_callbacks.db');

db.run(`
  CREATE TABLE IF NOT EXISTS callbacks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_body TEXT,
    received_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    ip_address TEXT,
    headers TEXT
  )
`, (err) => {
  if (err) {
    console.error('创建数据库表失败:', err);
  } else {
    console.log('数据库初始化成功');
  }
});

async function sendFeishuNotification(callbackData) {
  if (!ENABLE_FEISHU_NOTIFY) {
    return;
  }
  
  try {
    const messages = Array.isArray(callbackData) ? callbackData : [callbackData];
    let notificationText = '📱 短信状态回调通知\n\n';
    
    messages.forEach((item, index) => {
      const status = item.report_status || item.status || 'UNKNOWN';
      const isSuccess = status === 'SUCCESS';
      const statusEmoji = isSuccess ? '✅' : '❌';
      const mobile = item.mobile || item.phoneNumber || '未知';
      const maskedMobile = mobile.length > 7 ? 
        mobile.substring(0, 3) + '****' + mobile.substring(7) : mobile;
      
      if (messages.length > 1) {
        notificationText += `【消息 ${index + 1}】\n`;
      }
      
      notificationText += `手机号: ${maskedMobile}\n`;
      notificationText += `状态: ${statusEmoji} ${isSuccess ? '成功' : '失败'}\n`;
      
      if (item.user_receive_time || item.receiveTime) {
        notificationText += `时间: ${item.user_receive_time || item.receiveTime}\n`;
      }
      
      if (item.errmsg) {
        notificationText += `错误码: ${item.errmsg}\n`;
      }
      
      if (item.description) {
        notificationText += `描述: ${item.description}\n`;
      }
      
      if (item.sid) {
        notificationText += `消息ID: ${item.sid}\n`;
      }
      
      notificationText += '\n';
    });
    
    notificationText += `接收时间: ${moment().format('YYYY-MM-DD HH:mm:ss')}`;
    
    const response = await axios.post(FEISHU_WEBHOOK, {
      msg_type: 'text',
      content: {
        text: notificationText
      }
    }, {
      headers: {
        'Content-Type': 'application/json'
      },
      timeout: 5000
    });
    
    if (response.data && response.data.code === 0) {
      console.log('飞书通知发送成功');
    } else {
      console.error('飞书通知发送失败:', response.data);
    }
  } catch (error) {
    console.error('发送飞书通知时出错:', error.message);
  }
}

app.post('/sms/callback', (req, res) => {
  const clientIp = req.ip || req.connection.remoteAddress;
  const headers = JSON.stringify(req.headers);
  const requestBody = JSON.stringify(req.body);
  
  db.run(
    `INSERT INTO callbacks (request_body, ip_address, headers) VALUES (?, ?, ?)`,
    [requestBody, clientIp, headers],
    function(err) {
      if (err) {
        console.error('保存回调数据失败:', err);
        res.json({ result: 1, errmsg: '服务器错误' });
      } else {
        console.log(`收到短信回调，ID: ${this.lastID}`);
        console.log('回调内容:', req.body);
        
        sendFeishuNotification(req.body).catch(error => {
          console.error('异步发送飞书通知失败:', error);
        });
        
        res.json({ result: 0, errmsg: 'OK' });
      }
    }
  );
});

app.get('/api/callbacks', (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const offset = (page - 1) * limit;
  
  db.get('SELECT COUNT(*) as total FROM callbacks', (err, countResult) => {
    if (err) {
      res.status(500).json({ error: '获取数据失败' });
      return;
    }
    
    db.all(
      `SELECT * FROM callbacks ORDER BY received_at DESC LIMIT ? OFFSET ?`,
      [limit, offset],
      (err, rows) => {
        if (err) {
          res.status(500).json({ error: '获取数据失败' });
        } else {
          const processedRows = rows.map(row => {
            let parsedBody = {};
            let parsedHeaders = {};
            
            try {
              parsedBody = JSON.parse(row.request_body);
            } catch (e) {
              parsedBody = row.request_body;
            }
            
            try {
              parsedHeaders = JSON.parse(row.headers);
            } catch (e) {
              parsedHeaders = row.headers;
            }
            
            return {
              id: row.id,
              received_at: row.received_at,
              ip_address: row.ip_address,
              request_body: parsedBody,
              headers: parsedHeaders
            };
          });
          
          res.json({
            data: processedRows,
            pagination: {
              page,
              limit,
              total: countResult.total,
              totalPages: Math.ceil(countResult.total / limit)
            }
          });
        }
      }
    );
  });
});

app.delete('/api/callbacks/:id', (req, res) => {
  const id = req.params.id;
  
  db.run('DELETE FROM callbacks WHERE id = ?', [id], function(err) {
    if (err) {
      res.status(500).json({ error: '删除失败' });
    } else if (this.changes === 0) {
      res.status(404).json({ error: '记录不存在' });
    } else {
      res.json({ message: '删除成功' });
    }
  });
});

app.delete('/api/callbacks', (req, res) => {
  db.run('DELETE FROM callbacks', function(err) {
    if (err) {
      res.status(500).json({ error: '清空失败' });
    } else {
      res.json({ message: `已清空 ${this.changes} 条记录` });
    }
  });
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
  console.log(`短信回调接收地址: http://localhost:${PORT}/sms/callback`);
  console.log(`查看回调记录: http://localhost:${PORT}`);
  console.log(`飞书通知: ${ENABLE_FEISHU_NOTIFY ? '已启用' : '已禁用'}`);
  if (ENABLE_FEISHU_NOTIFY) {
    console.log(`飞书 Webhook: ${FEISHU_WEBHOOK.substring(0, 50)}...`);
  }
});