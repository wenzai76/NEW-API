import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Input, Select, Space, Spin, Tag, TextArea, Typography } from '@douyinfe/semi-ui';
import { API, showError, showInfo, showSuccess, updateAPI } from '../../helpers';
import './styles.css';

const { Title, Text } = Typography;

const MAX_REFERENCE_IMAGES = 16;
const MAX_REFERENCE_BYTES = 25 * 1024 * 1024;
const TARGET_COMPRESS_BYTES = 24 * 1024 * 1024;
const MAX_REFERENCE_EDGE = 3840;
const MIN_IMAGE_SIDE = 16;
const MAX_IMAGE_SIDE = 3840;
const MIN_IMAGE_PIXELS = 655360;
const MAX_IMAGE_PIXELS = 8294400;
const MAX_IMAGE_ASPECT_RATIO = 3;
const MAX_REQUEST_CONCURRENCY = 6;
const UPLOAD_PROCESS_CONCURRENCY = 3;

const SIZE_OPTIONS = [
  { label: 'auto', value: 'auto' },
  { label: '1024x1024', value: '1024x1024' },
  { label: '2048x2048', value: '2048x2048' },
  { label: '1536x1024', value: '1536x1024' },
  { label: '1024x1536', value: '1024x1536' },
  { label: '2048x1152', value: '2048x1152' },
  { label: '1152x2048', value: '1152x2048' },
  { label: '3840x2160', value: '3840x2160' },
  { label: '2160x3840', value: '2160x3840' },
  { label: '自定义', value: 'custom' },
];

const QUALITY_OPTIONS = [
  { label: '自动', value: 'auto' },
  { label: '低', value: 'low' },
  { label: '中', value: 'medium' },
  { label: '高', value: 'high' },
];

const OUTPUT_FORMAT_OPTIONS = [
  { label: 'png', value: 'png' },
  { label: 'jpeg', value: 'jpeg' },
  { label: 'webp', value: 'webp' },
];

const MODE_OPTIONS = [
  { label: '文生图', value: 'generate' },
  { label: '图生图', value: 'edit' },
];

const CONCURRENCY_OPTIONS = Array.from({ length: MAX_REQUEST_CONCURRENCY }, (_, index) => ({
  label: `${index + 1}`,
  value: index + 1,
}));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function getUserSession() {
  const raw = localStorage.getItem('user');
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    localStorage.removeItem('user');
    return null;
  }
}

function hasValidUserSession() {
  const user = getUserSession();
  return !!user;
}

function clearUserSession() {
  localStorage.removeItem('user');
  updateAPI();
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function parseResolution(sizeText) {
  const normalized = String(sizeText || '').trim().toLowerCase();
  const matched = normalized.match(/^(\d{2,5})x(\d{2,5})$/);
  if (!matched) return null;
  const width = Number(matched[1]);
  const height = Number(matched[2]);
  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    return null;
  }
  return { width, height };
}

function validateResolution(width, height) {
  if (width < MIN_IMAGE_SIDE || height < MIN_IMAGE_SIDE) {
    return `尺寸无效：最短边不能小于 ${MIN_IMAGE_SIDE}px。`;
  }
  if (width > MAX_IMAGE_SIDE || height > MAX_IMAGE_SIDE) {
    return `尺寸无效：最长边不能超过 ${MAX_IMAGE_SIDE}px。`;
  }
  const pixels = width * height;
  if (pixels < MIN_IMAGE_PIXELS || pixels > MAX_IMAGE_PIXELS) {
    return `尺寸无效：总像素需在 ${MIN_IMAGE_PIXELS.toLocaleString()} ~ ${MAX_IMAGE_PIXELS.toLocaleString()} 之间。`;
  }
  const ratio = Math.max(width / height, height / width);
  if (ratio > MAX_IMAGE_ASPECT_RATIO) {
    return `尺寸无效：长宽比不能超过 ${MAX_IMAGE_ASPECT_RATIO}:1。`;
  }
  return '';
}

function normalizeSize(sizePreset, customSize) {
  const selected = String(sizePreset || '').trim().toLowerCase();
  if (selected === 'auto') {
    return { value: 'auto', error: '' };
  }

  const sizeText =
    selected === 'custom'
      ? String(customSize || '').trim().toLowerCase()
      : selected;

  const parsed = parseResolution(sizeText);
  if (!parsed) {
    return {
      value: '',
      error: '尺寸格式无效，请使用 WIDTHxHEIGHT，例如 1536x1024。',
    };
  }

  const error = validateResolution(parsed.width, parsed.height);
  if (error) {
    return { value: '', error };
  }
  return { value: `${parsed.width}x${parsed.height}`, error: '' };
}

function isUnauthorized(error) {
  const status = error?.response?.status;
  if (status === 401) return true;
  const message =
    error?.response?.data?.message ||
    error?.response?.data?.error?.message ||
    error?.message ||
    '';
  return /(unauthorized|not logged in|token|login|expired)/i.test(String(message));
}

function unwrapApiData(response) {
  const body = response?.data;
  if (body && typeof body === 'object' && Object.prototype.hasOwnProperty.call(body, 'success')) {
    if (!body.success) {
      throw new Error(body.message || '请求失败');
    }
    return body.data ?? {};
  }
  return body ?? {};
}

function getResultPayload(responseBody) {
  if (!responseBody || typeof responseBody !== 'object') return {};
  if (Array.isArray(responseBody.data)) return responseBody;
  if (responseBody.data && typeof responseBody.data === 'object' && Array.isArray(responseBody.data.data)) {
    return responseBody.data;
  }
  return responseBody;
}

function buildImageUrlFromResultItem(item, outputFormat) {
  if (!item || typeof item !== 'object') return '';
  const rawUrl = item.url || item.image_url || item.imageUrl || '';
  if (typeof rawUrl === 'string' && rawUrl.trim().length > 0) {
    if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://') || rawUrl.startsWith('data:') || rawUrl.startsWith('blob:')) {
      return rawUrl;
    }
    if (rawUrl.startsWith('/')) {
      return `${window.location.origin}${rawUrl}`;
    }
    return rawUrl;
  }

  const b64 = item.b64_json || item.b64 || item.base64 || '';
  if (typeof b64 !== 'string' || b64.trim().length === 0) {
    return '';
  }
  const mime =
    outputFormat === 'jpeg'
      ? 'image/jpeg'
      : outputFormat === 'webp'
        ? 'image/webp'
        : 'image/png';
  return `data:${mime};base64,${b64}`;
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`图片解码失败：${file.name}`));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('图片编码失败'));
          return;
        }
        resolve(blob);
      },
      type,
      quality,
    );
  });
}

async function compressReferenceImage(file) {
  if (!file) {
    throw new Error('图片文件为空。');
  }
  if (!String(file.type || '').startsWith('image/')) {
    throw new Error(`仅支持图片文件：${file.name}`);
  }

  const image = await loadImage(file);
  const originalWidth = image.naturalWidth || 0;
  const originalHeight = image.naturalHeight || 0;
  if (originalWidth <= 0 || originalHeight <= 0) {
    throw new Error(`图片尺寸读取失败：${file.name}`);
  }

  const maxEdge = Math.max(originalWidth, originalHeight);
  const edgeScale = maxEdge > MAX_REFERENCE_EDGE ? MAX_REFERENCE_EDGE / maxEdge : 1;
  const baseWidth = Math.max(1, Math.round(originalWidth * edgeScale));
  const baseHeight = Math.max(1, Math.round(originalHeight * edgeScale));
  const resized = edgeScale < 1;

  const canvas = document.createElement('canvas');
  canvas.width = baseWidth;
  canvas.height = baseHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('浏览器不支持 Canvas 上下文。');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, baseWidth, baseHeight);

  const originalType = String(file.type || '').toLowerCase();
  const outputType = ['image/png', 'image/jpeg', 'image/webp'].includes(originalType)
    ? originalType
    : 'image/jpeg';
  const qualities = outputType === 'image/png'
    ? [undefined]
    : [0.95, 0.9, 0.85, 0.8];

  let bestUnderTarget = null;
  let bestUnderLimit = null;

  for (const quality of qualities) {
    const blob = await canvasToBlob(canvas, outputType, quality);
    if (blob.size <= MAX_REFERENCE_BYTES && (!bestUnderLimit || blob.size > bestUnderLimit.size)) {
      bestUnderLimit = blob;
    }
    if (blob.size <= TARGET_COMPRESS_BYTES && (!bestUnderTarget || blob.size > bestUnderTarget.size)) {
      bestUnderTarget = blob;
    }
  }

  let picked = bestUnderTarget || bestUnderLimit;
  let pickedType = outputType;
  let finalWidth = baseWidth;
  let finalHeight = baseHeight;

  if (!picked) {
    const jpegScales = [1, 0.95, 0.9, 0.86, 0.82, 0.78, 0.74, 0.7, 0.66, 0.62, 0.58, 0.54, 0.5, 0.46, 0.42, 0.38];
    const jpegQualities = [0.95, 0.92, 0.9, 0.88, 0.85, 0.82, 0.79, 0.76, 0.73, 0.7, 0.67, 0.64, 0.61, 0.58, 0.55];

    for (const scale of jpegScales) {
      const width = Math.max(1, Math.floor(baseWidth * scale));
      const height = Math.max(1, Math.floor(baseHeight * scale));
      const scaledCanvas = document.createElement('canvas');
      scaledCanvas.width = width;
      scaledCanvas.height = height;
      const scaledCtx = scaledCanvas.getContext('2d');
      if (!scaledCtx) {
        throw new Error('浏览器不支持 Canvas 上下文。');
      }
      scaledCtx.imageSmoothingEnabled = true;
      scaledCtx.imageSmoothingQuality = 'high';
      scaledCtx.drawImage(image, 0, 0, width, height);

      for (const quality of jpegQualities) {
        const blob = await canvasToBlob(scaledCanvas, 'image/jpeg', quality);
        if (blob.size <= MAX_REFERENCE_BYTES && (!bestUnderLimit || blob.size > bestUnderLimit.size)) {
          bestUnderLimit = blob;
          finalWidth = width;
          finalHeight = height;
        }
        if (blob.size <= TARGET_COMPRESS_BYTES && (!bestUnderTarget || blob.size > bestUnderTarget.size)) {
          bestUnderTarget = blob;
          finalWidth = width;
          finalHeight = height;
        }
      }
      await sleep(0);
    }
    picked = bestUnderTarget || bestUnderLimit;
    pickedType = 'image/jpeg';
  }

  if (!picked) {
    throw new Error(`无法将 ${file.name} 压缩到 25MB 以下。`);
  }

  const ext =
    pickedType === 'image/png'
      ? 'png'
      : pickedType === 'image/webp'
        ? 'webp'
        : 'jpg';
  const safeName = file.name.replace(/\.[^.]+$/, '');
  const outputFile = new File([picked], `${safeName}.${ext}`, {
    type: pickedType,
    lastModified: Date.now(),
  });

  return {
    file: outputFile,
    resized,
    compressed: outputFile.size < file.size || pickedType !== originalType,
    originalSize: file.size,
    compressedSize: outputFile.size,
    originalWidth,
    originalHeight,
    finalWidth,
    finalHeight,
  };
}

function createReferenceViewModel(processed) {
  const previewUrl = URL.createObjectURL(processed.file);
  return {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    file: processed.file,
    previewUrl,
    name: processed.file.name,
    size: processed.file.size,
    resized: processed.resized,
    compressed: processed.compressed,
    originalSize: processed.originalSize,
    compressedSize: processed.compressedSize,
    originalWidth: processed.originalWidth,
    originalHeight: processed.originalHeight,
    finalWidth: processed.finalWidth,
    finalHeight: processed.finalHeight,
  };
}

async function mapWithConcurrency(items, concurrency, worker) {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }
  const outputs = new Array(items.length);
  const workerCount = Math.max(1, Math.min(concurrency || 1, items.length));
  let cursor = 0;

  const jobs = Array.from({ length: workerCount }, async () => {
    while (true) {
      const current = cursor;
      cursor += 1;
      if (current >= items.length) {
        break;
      }
      outputs[current] = await worker(items[current], current);
    }
  });

  await Promise.all(jobs);
  return outputs;
}

const Image2Page = () => {
  const navigate = useNavigate();
  const progressTimerRef = useRef(null);
  const mountedRef = useRef(true);
  const fileInputRef = useRef(null);

  const [loadingMeta, setLoadingMeta] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingRefs, setUploadingRefs] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');

  const [image2Enabled, setImage2Enabled] = useState(true);
  const [tokens, setTokens] = useState([]);
  const [results, setResults] = useState([]);
  const [references, setReferences] = useState([]);

  const [formData, setFormData] = useState({
    mode: 'generate',
    token_id: '',
    model: 'gpt-image-2',
    prompt: '',
    size: '1024x1024',
    custom_size: '',
    quality: 'auto',
    output_format: 'png',
    concurrency: 1,
  });

  const ensureSession = () => {
    if (hasValidUserSession()) return true;
    clearUserSession();
    navigate('/login', { replace: true, state: { from: { pathname: '/image2' } } });
    return false;
  };

  const startProgress = (mode, totalRequests) => {
    if (progressTimerRef.current) {
      clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    setProgress(8);
    if (totalRequests > 1) {
      setProgressLabel(`${mode === 'edit' ? '正在修图' : '正在生成图片'} (0/${totalRequests})`);
    } else {
      setProgressLabel(mode === 'edit' ? '正在修图...' : '正在生成图片...');
    }
    progressTimerRef.current = setInterval(() => {
      setProgress((prev) => (prev >= 92 ? prev : Math.min(prev + (Math.random() * 7 + 2), 92)));
    }, 450);
  };
  const finishProgress = () => {
    if (progressTimerRef.current) {
      clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    setProgress(100);
    setTimeout(() => {
      if (!mountedRef.current) return;
      setProgress(0);
      setProgressLabel('');
    }, 600);
  };

  const handleUnauthorized = () => {
    clearUserSession();
    navigate('/login', { replace: true, state: { from: { pathname: '/image2' } } });
  };

  const fetchMeta = async () => {
    if (!ensureSession()) return;
    setLoadingMeta(true);
    try {
      const [configRes, tokensRes] = await Promise.all([API.get('/api/image2/config'), API.get('/api/image2/tokens')]);
      const configData = unwrapApiData(configRes);
      const tokensData = unwrapApiData(tokensRes);

      const serverTokens = Array.isArray(tokensData.tokens) ? tokensData.tokens : [];
      const defaultModel =
        String(tokensData.default_model || configData.default_model || '').trim() || 'gpt-image-2';

      setImage2Enabled(configData.enabled !== false);
      setTokens(serverTokens);
      setFormData((prev) => ({
        ...prev,
        model: defaultModel,
        token_id: prev.token_id || (serverTokens[0] ? String(serverTokens[0].id) : ''),
      }));
    } catch (error) {
      if (isUnauthorized(error)) {
        handleUnauthorized();
        return;
      }
      showError(error?.message || '加载图像工坊配置失败');
    } finally {
      if (mountedRef.current) {
        setLoadingMeta(false);
      }
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    fetchMeta();
    return () => {
      mountedRef.current = false;
      if (progressTimerRef.current) {
        clearInterval(progressTimerRef.current);
      }
      references.forEach((item) => {
        if (item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tokenOptions = useMemo(
    () =>
      tokens.map((token) => ({
        label: `${token.name} (${token.effective_group || token.group || 'auto'})`,
        value: String(token.id),
      })),
    [tokens],
  );

  const removeReference = (id) => {
    setReferences((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const clearReferences = () => {
    setReferences((prev) => {
      prev.forEach((item) => {
        if (item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
      return [];
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleReferenceUpload = async (event) => {
    const files = Array.from(event?.target?.files || []);
    if (files.length === 0) return;

    if (references.length + files.length > MAX_REFERENCE_IMAGES) {
      showInfo(`最多上传 ${MAX_REFERENCE_IMAGES} 张参考图。`);
      event.target.value = '';
      return;
    }

    setUploadingRefs(true);
    try {
      const processedFiles = await mapWithConcurrency(
        files,
        UPLOAD_PROCESS_CONCURRENCY,
        (file) => compressReferenceImage(file),
      );

      const built = [];
      let compressedCount = 0;
      let resizedCount = 0;
      for (let i = 0; i < processedFiles.length; i += 1) {
        const processed = processedFiles[i];
        const file = files[i];
        if (processed.file.size > MAX_REFERENCE_BYTES) {
          throw new Error(
            `${file.name} 处理后仍为 ${formatBytes(processed.file.size)}，依然超过 25MB。`,
          );
        }
        if (processed.compressed) {
          compressedCount += 1;
        }
        if (processed.resized) {
          resizedCount += 1;
        }
        built.push(createReferenceViewModel(processed));
      }

      setReferences((prev) => [...prev, ...built]);
      if (resizedCount > 0 || compressedCount > 0) {
        showSuccess(
          `已处理 ${built.length} 张参考图（缩放 ${resizedCount} 张，压缩 ${compressedCount} 张）。`,
        );
      }
    } catch (error) {
      showError(error?.message || '处理参考图失败');
    } finally {
      setUploadingRefs(false);
      event.target.value = '';
    }
  };
  const handleLogout = async () => {
    try {
      await API.get('/api/user/logout', { skipErrorHandler: true });
    } catch {
      // no-op
    } finally {
      clearUserSession();
      navigate('/login', { replace: true, state: { from: { pathname: '/image2' } } });
    }
  };

  const handleSubmit = async () => {
    if (!ensureSession()) return;
    if (!formData.token_id) {
      showInfo('请先选择令牌。');
      return;
    }
    if (!formData.prompt.trim()) {
      showInfo('请输入提示词。');
      return;
    }
    if (formData.mode === 'edit' && references.length === 0) {
      showInfo('请至少上传一张参考图。');
      return;
    }

    const normalized = normalizeSize(formData.size, formData.custom_size);
    if (!normalized.value) {
      showInfo(normalized.error || '尺寸格式无效。');
      return;
    }

    const normalizedSize = normalized.value;
    const rawConcurrency = Number(formData.concurrency || 1);
    const requestConcurrency = Math.max(
      1,
      Math.min(
        MAX_REQUEST_CONCURRENCY,
        Number.isFinite(rawConcurrency) ? Math.floor(rawConcurrency) : 1,
      ),
    );

    setSubmitting(true);
    setResults([]);
    startProgress(formData.mode, requestConcurrency);

    try {
      const requestIndexes = Array.from({ length: requestConcurrency }, (_, index) => index);
      let finishedCount = 0;

      const settled = await Promise.allSettled(
        requestIndexes.map(async (requestIndex) => {
          try {
            let response;
            if (formData.mode === 'edit') {
              const uploadData = new FormData();
              uploadData.append('token_id', String(formData.token_id));
              uploadData.append('model', formData.model.trim());
              uploadData.append('prompt', formData.prompt.trim());
              uploadData.append('size', normalizedSize);
              uploadData.append('quality', formData.quality);
              uploadData.append('output_format', formData.output_format);
              references.forEach((item) => {
                uploadData.append('image[]', item.file, item.file.name);
              });
              response = await API.post('/api/image2/edit', uploadData, {
                headers: { 'Content-Type': 'multipart/form-data' },
                timeout: 300000,
              });
            } else {
              const payload = {
                token_id: Number(formData.token_id),
                model: formData.model.trim(),
                prompt: formData.prompt.trim(),
                size: normalizedSize,
                quality: formData.quality,
                output_format: formData.output_format,
              };
              response = await API.post('/api/image2/generate', payload, { timeout: 300000 });
            }

            const responsePayload = getResultPayload(response?.data);
            const responseItems = Array.isArray(responsePayload?.data) ? responsePayload.data : [];
            const normalizedItems = responseItems
              .map((item, itemIndex) => {
                const imageUrl = buildImageUrlFromResultItem(item, formData.output_format);
                if (!imageUrl) {
                  return null;
                }
                return {
                  id: `${Date.now()}-${requestIndex}-${itemIndex}-${Math.random().toString(16).slice(2)}`,
                  imageUrl,
                  revisedPrompt: item?.revised_prompt || item?.revisedPrompt || '',
                  requestIndex,
                };
              })
              .filter(Boolean);

            if (normalizedItems.length === 0) {
              throw new Error(`第 ${requestIndex + 1} 个并发请求未返回可用图片。`);
            }
            return normalizedItems;
          } finally {
            finishedCount += 1;
            setProgress((prev) => {
              const next = Math.min(95, 8 + Math.round((finishedCount / requestConcurrency) * 84));
              return Math.max(prev, next);
            });
            if (requestConcurrency > 1) {
              setProgressLabel(`${formData.mode === 'edit' ? '正在修图' : '正在生成图片'} (${finishedCount}/${requestConcurrency})`);
            }
          }
        }),
      );

      const mergedResults = [];
      const failedMessages = [];
      let successRequestCount = 0;

      settled.forEach((item) => {
        if (item.status === 'fulfilled') {
          successRequestCount += 1;
          mergedResults.push(...item.value);
          return;
        }
        const reason = item.reason;
        const message =
          reason?.response?.data?.error?.message ||
          reason?.response?.data?.message ||
          reason?.message ||
          String(reason || '未知错误');
        failedMessages.push(message);
      });

      if (mergedResults.length === 0) {
        throw new Error(failedMessages[0] || '返回结果中没有可用图片。');
      }

      setResults(mergedResults);
      if (failedMessages.length > 0) {
        showInfo(`并发完成：成功 ${successRequestCount}/${requestConcurrency}，失败 ${failedMessages.length}。`);
      } else {
        showSuccess(`${formData.mode === 'edit' ? '修图' : '生成'}完成，共 ${mergedResults.length} 张。`);
      }
    } catch (error) {
      if (isUnauthorized(error)) {
        handleUnauthorized();
        return;
      }
      const message =
        error?.response?.data?.error?.message ||
        error?.response?.data?.message ||
        error?.message ||
        '图片生成失败';
      const withHint = /upstream request failed/i.test(message)
        ? `${message}（更可能是上游渠道、密钥或模型映射问题）`
        : message;
      showError(withHint);
    } finally {
      if (mountedRef.current) {
        setSubmitting(false);
        finishProgress();
      }
    }
  };

  const handleDownload = (imageUrl, index = 1) => {
    if (!imageUrl) return;
    const ext = formData.output_format === 'jpeg' ? 'jpg' : formData.output_format;
    const a = document.createElement('a');
    a.href = imageUrl;
    a.download = `image2-${Date.now()}-${index}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  if (loadingMeta) {
    return (
      <div className='i2-shell'>
        <div className='i2-orb i2-orb-one' />
        <div className='i2-orb i2-orb-two' />
        <div className='i2-orb i2-orb-three' />
        <div className='i2-loading-wrap'>
          <Spin size='large' />
          <Text className='i2-form-desc'>正在加载图像工坊...</Text>
        </div>
      </div>
    );
  }

  return (
    <div className='i2-shell'>
      <div className='i2-orb i2-orb-one' />
      <div className='i2-orb i2-orb-two' />
      <div className='i2-orb i2-orb-three' />

      <div className='i2-studio'>
        <Card className='i2-studio-head i2-fade-up'>
          <div className='i2-head-actions'>
            <Button theme='borderless' type='tertiary' onClick={handleLogout}>
              退出登录
            </Button>
          </div>
          <Space vertical spacing={6}>
            <Title heading={3} className='i2-studio-title'>
              图像工坊
            </Title>
            <Text className='i2-studio-desc'>
              已集成在 NEW-API 中，使用与主站一致的账号会话与侧栏导航。
            </Text>
            {!image2Enabled && (
              <Tag color='red'>
                图像工坊已被管理员关闭。
              </Tag>
            )}
          </Space>
        </Card>

        <div className='i2-studio-grid'>
          <Card className='i2-studio-card i2-fade-up i2-delay-1'>
            <Space vertical spacing={12} style={{ width: '100%' }}>
              <h2 className='i2-section-title'>生成设置</h2>

              <div className='i2-field-grid i2-grid-2'>
                <div className='i2-field'>
                  <span className='i2-field-label'>模式</span>
                  <Select
                    optionList={MODE_OPTIONS}
                    value={formData.mode}
                    onChange={(value) => setFormData((prev) => ({ ...prev, mode: value }))}
                  />
                </div>

                <div className='i2-field'>
                  <span className='i2-field-label'>令牌</span>
                  <Select
                    optionList={tokenOptions}
                    value={formData.token_id}
                    placeholder='请选择令牌'
                    onChange={(value) => setFormData((prev) => ({ ...prev, token_id: value }))}
                  />
                  <span className='i2-field-hint'>
                    仅显示当前分组可用且已启用的令牌。
                  </span>
                </div>
              </div>

              <div className='i2-field'>
                <span className='i2-field-label'>模型</span>
                <Input
                  value={formData.model}
                  onChange={(value) => setFormData((prev) => ({ ...prev, model: value }))}
                  placeholder='gpt-image-2'
                />
              </div>

              <div className='i2-field'>
                <span className='i2-field-label'>提示词</span>
                <TextArea
                  rows={5}
                  maxCount={4000}
                  value={formData.prompt}
                  onChange={(value) => setFormData((prev) => ({ ...prev, prompt: value }))}
                  placeholder={
                    formData.mode === 'edit'
                      ? '描述你希望如何编辑上传的图片。'
                      : '描述你想生成的图片内容。'
                  }
                />
              </div>

              <div className='i2-field-grid i2-grid-4'>
                <div className='i2-field'>
                  <span className='i2-field-label'>尺寸</span>
                  <Select
                    optionList={SIZE_OPTIONS}
                    value={formData.size}
                    onChange={(value) => setFormData((prev) => ({ ...prev, size: value }))}
                  />
                  {formData.size === 'custom' && (
                    <Input
                      style={{ marginTop: 8 }}
                      value={formData.custom_size}
                      onChange={(value) => setFormData((prev) => ({ ...prev, custom_size: value }))}
                      placeholder='例如 3840x2160'
                    />
                  )}
                </div>

                <div className='i2-field'>
                  <span className='i2-field-label'>质量</span>
                  <Select
                    optionList={QUALITY_OPTIONS}
                    value={formData.quality}
                    onChange={(value) => setFormData((prev) => ({ ...prev, quality: value }))}
                  />
                </div>

                <div className='i2-field'>
                  <span className='i2-field-label'>输出格式</span>
                  <Select
                    optionList={OUTPUT_FORMAT_OPTIONS}
                    value={formData.output_format}
                    onChange={(value) => setFormData((prev) => ({ ...prev, output_format: value }))}
                  />
                </div>

                <div className='i2-field'>
                  <span className='i2-field-label'>并发请求</span>
                  <Select
                    optionList={CONCURRENCY_OPTIONS}
                    value={formData.concurrency}
                    onChange={(value) => setFormData((prev) => ({ ...prev, concurrency: Number(value) || 1 }))}
                  />
                  <span className='i2-field-hint'>
                    并发用于同时发起多条请求，单次建议 1-3。
                  </span>
                </div>
              </div>
              {formData.mode === 'edit' && (
                <div className='i2-field'>
                  <span className='i2-field-label'>参考图</span>
                  <div className='i2-upload-box'>
                    <input
                      ref={fileInputRef}
                      className='i2-upload-input'
                      type='file'
                      multiple
                      accept='image/*'
                      onChange={handleReferenceUpload}
                      disabled={uploadingRefs || submitting}
                    />
                    <Text className='i2-upload-hint'>
                      最多上传 {MAX_REFERENCE_IMAGES} 张，每张不超过 25MB。若图片最长边超过 3840px 会自动等比缩小（不裁切）；处理后仍超限时会继续压缩到约 24MB。
                    </Text>
                    <div className='i2-upload-actions'>
                      <Button
                        size='small'
                        theme='borderless'
                        type='tertiary'
                        onClick={clearReferences}
                        disabled={references.length === 0 || uploadingRefs || submitting}
                      >
                        清空参考图
                      </Button>
                    </div>
                  </div>

                  {references.length > 0 && (
                    <div className='i2-ref-grid'>
                      {references.map((item) => (
                        <div className='i2-ref-item' key={item.id}>
                          <img className='i2-ref-image' src={item.previewUrl} alt={item.name} />
                          <button
                            type='button'
                            className='i2-ref-remove'
                            onClick={() => removeReference(item.id)}
                            disabled={submitting}
                          >
                            移除
                          </button>
                          <div className='i2-ref-meta'>
                            <div className='i2-ref-name' title={item.name}>
                              {item.name}
                            </div>
                            <div className='i2-ref-size'>
                              {(item.resized || item.compressed)
                                ? `${item.originalWidth}x${item.originalHeight} / ${formatBytes(item.originalSize)} => ${item.finalWidth}x${item.finalHeight} / ${formatBytes(item.compressedSize)}`
                                : formatBytes(item.size)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {progress > 0 && (
                <div className='i2-progress-wrap'>
                  <div className='i2-progress-track'>
                    <div className='i2-progress-fill' style={{ width: `${progress}%` }} />
                  </div>
                  <span className='i2-progress-text'>
                    {progressLabel} {Math.round(progress)}%
                  </span>
                </div>
              )}

              <div className='i2-action-row'>
                <Button theme='borderless' onClick={fetchMeta} disabled={loadingMeta || submitting || uploadingRefs}>
                  刷新令牌
                </Button>
                <Button
                  className='i2-primary-btn'
                  theme='solid'
                  type='primary'
                  loading={submitting}
                  disabled={!image2Enabled || uploadingRefs || tokenOptions.length === 0}
                  onClick={handleSubmit}
                >
                  {formData.mode === 'edit' ? '开始修图' : '开始生成'}
                </Button>
              </div>
            </Space>
          </Card>

          <Card className='i2-preview-card i2-fade-up i2-delay-2'>
            <Space vertical spacing={12} style={{ width: '100%' }}>
              <h2 className='i2-section-title'>生成结果</h2>

              {results.length > 0 ? (
                <div className='i2-result-grid'>
                  {results.map((item, index) => (
                    <div className='i2-result-item' key={item.id || `${index}-${item.imageUrl}`}>
                      <img className='i2-result-image' src={item.imageUrl} alt={`生成结果-${index + 1}`} />
                      {item.revisedPrompt ? (
                        <Text className='i2-form-desc'>修订提示词：{item.revisedPrompt}</Text>
                      ) : null}
                      <div className='i2-result-actions'>
                        <Tag color='blue'>请求 #{item.requestIndex + 1}</Tag>
                        <Button size='small' onClick={() => handleDownload(item.imageUrl, index + 1)}>
                          下载图片
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className='i2-result-empty'>
                  <p style={{ margin: 0 }}>
                    暂无图片。
                    <br />
                    配置提示词和令牌后即可生成。
                  </p>
                </div>
              )}
            </Space>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Image2Page;







