// Model selection
let selectedModel = 'chatgpt';

document.querySelectorAll('.model-card').forEach(card => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.model-card').forEach(c => c.classList.remove('active'));
    card.classList.add('active');
    selectedModel = card.dataset.model;
  });
});

// Character count
const textarea = document.getElementById('description');
const charCount = document.getElementById('charCount');
textarea.addEventListener('input', () => {
  charCount.textContent = textarea.value.length;
});

// Generate prompt
async function generatePrompt() {
  const description = textarea.value.trim();
  if (!description) {
    showToast('请先输入需求描述');
    return;
  }

  const btn = document.getElementById('generateBtn');
  const outputSection = document.getElementById('outputSection');
  const resultRaw = document.getElementById('resultRaw');

  btn.disabled = true;
  btn.querySelector('.btn-text').textContent = '生成中...';
  outputSection.style.display = 'block';
  resultRaw.innerHTML = '<span class="cursor-blink"></span>';

  let fullText = '';

  try {
    const response = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description, model: selectedModel })
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || '请求失败');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop(); // keep incomplete line

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        try {
          const data = JSON.parse(line.slice(6));
          if (data.error) throw new Error(data.error);
          if (data.done) break;
          if (data.text) {
            fullText += data.text;
            resultRaw.innerHTML = marked.parse(fullText);
            resultRaw.scrollIntoView({ behavior: 'smooth', block: 'end' });
          }
        } catch (e) {
          if (e.message !== 'Unexpected end of JSON input') throw e;
        }
      }
    }
  } catch (err) {
    resultRaw.innerHTML = `<p style="color:#ef4444">生成失败：${err.message}</p>`;
    showToast('生成失败，请检查配置');
  } finally {
    btn.disabled = false;
    btn.querySelector('.btn-text').textContent = '生成提示词';
  }
}

// Copy result
function copyResult() {
  const text = document.getElementById('resultRaw').innerText;
  if (!text) { showToast('没有内容可复制'); return; }
  navigator.clipboard.writeText(text).then(() => {
    showToast('已复制到剪贴板');
  }).catch(() => {
    showToast('复制失败，请手动选择');
  });
}

// Toast
function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2500);
}
