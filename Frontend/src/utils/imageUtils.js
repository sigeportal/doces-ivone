/**
 * Utilitários centralizados para resolução, otimização e redimensionamento de imagens
 * Portal Delivery - Doces Ivone
 */

/**
 * Converte qualquer formato de imagem vindo da API/Banco para uma URL válida no navegador:
 * - Se for URL http/https, blob: ou data: -> retorna como está
 * - Se for base64 puro (sem prefixo data:image/...) -> adiciona o prefixo correto
 */
export function resolveImageUrl(image) {
  if (!image) return null;
  if (typeof image !== 'string') return null;

  const trimmed = image.trim();
  if (!trimmed) return null;

  // Se já tem esquema completo
  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }

  // Caminhos estáticos relativos do próprio frontend
  if (
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/icons/') ||
    trimmed.startsWith('/favicon') ||
    trimmed.startsWith('./assets/')
  ) {
    return trimmed;
  }

  // Se for Base64 puro (formato armazenado no Firebird / PRO_IMAGEM)
  // Assinatura PNG: iVBORw0KGgo
  if (trimmed.startsWith('iVBORw0KGgo')) {
    return `data:image/png;base64,${trimmed}`;
  }

  // Assinatura WebP: UklGR
  if (trimmed.startsWith('UklGR')) {
    return `data:image/webp;base64,${trimmed}`;
  }

  // Padrão JPEG (assinatura /9j/ ou fallback padrão para fotos de produtos)
  return `data:image/jpeg;base64,${trimmed}`;
}

/**
 * Remove qualquer prefixo data:...;base64, para salvar como Base64 puro no banco
 */
export function extractRawBase64(imageStr) {
  if (!imageStr || typeof imageStr !== 'string') return '';
  const trimmed = imageStr.trim();
  if (trimmed.includes('base64,')) {
    return trimmed.split('base64,')[1].trim();
  }
  return trimmed;
}

/**
 * Redimensiona e comprime uma imagem (File ou Blob) no próprio navegador via HTML5 Canvas.
 * - Mantém a proporção de aspecto (aspect ratio)
 * - Converte para JPEG com compressão otimizada (82%)
 * - Evita gerar Base64 pesados no banco de dados
 *
 * @param {File|Blob} file Arquivo de imagem selecionado pelo usuário
 * @param {Object} options Configurações de redimensionamento
 * @param {number} options.maxWidth Largura máxima (padrão: 800)
 * @param {number} options.maxHeight Altura máxima (padrão: 800)
 * @param {number} options.quality Qualidade JPEG de 0.1 a 1.0 (padrão: 0.82)
 * @returns {Promise<{ rawBase64: string, dataUrl: string, originalSize: number, newSize: number, width: number, height: number }>}
 */
export function resizeImageFile(file, options = {}) {
  const {
    maxWidth = 800,
    maxHeight = 800,
    quality = 0.82
  } = options;

  return new Promise((resolve, reject) => {
    if (!file || !(file instanceof Blob)) {
      return reject(new Error('Nenhum arquivo válido fornecido'));
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo de imagem'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagem inválido ou corrompido'));
      img.onload = () => {
        try {
          let { width, height } = img;

          // Calcula proporção para não distorcer
          if (width > maxWidth || height > maxHeight) {
            const ratio = Math.min(maxWidth / width, maxHeight / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext('2d');
          if (!ctx) {
            return reject(new Error('Não foi possível inicializar o canvas 2D'));
          }

          // Fundo branco caso a imagem original tenha transparência PNG
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);

          // Suavização de alta qualidade
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';

          // Desenha a imagem redimensionada
          ctx.drawImage(img, 0, 0, width, height);

          // Exporta como JPEG otimizado
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          const rawBase64 = extractRawBase64(dataUrl);

          // Estima o tamanho em bytes do base64 gerado
          const newSize = Math.round((rawBase64.length * 3) / 4);

          resolve({
            rawBase64,
            dataUrl,
            originalSize: file.size,
            newSize,
            width,
            height,
          });
        } catch (err) {
          reject(err);
        }
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Formata bytes legíveis (ex: 1.2 MB, 85 KB)
 */
export function formatBytes(bytes, decimals = 1) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}
