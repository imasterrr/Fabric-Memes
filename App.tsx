import React, { useState, useEffect, useCallback } from 'react';
import { generateMeme, generateMemeVariation, generateGif } from './services/geminiService';
import { memeTemplates } from './memeTemplates';
import type { GeneratedMeme, VariationGenerationState, MemeTemplate, GifGenerationState } from './types';
import { AppState } from './types';
import { Spinner } from './components/Spinner';
import { LogoIcon, UploadIcon, WandIcon, PhotoIcon, ExclamationTriangleIcon, FilmIcon } from './components/icons';

const VARIATION_LOADING_MESSAGES = [
  "Нейросеть размышляет над шуткой...",
  "Подбираем новые ракурсы...",
  "Рендерим альтернативную реальность...",
  "Добавляем щепотку безумия...",
  "Почти готово, держитесь!",
];

const GIF_LOADING_MESSAGES = [
  "Анимируем пиксели...",
  "Оживляем мем...",
  "Это может занять несколько минут...",
  "Собираем кадры воедино...",
  "Почти готово, магия на подходе!",
];

/**
 * Resizes an image from a data URL to a maximum size, preserving aspect ratio.
 * @param imageUrl The data URL of the image to resize.
 * @param maxSize The maximum width or height of the resized image.
 * @returns A promise that resolves with the base64 string of the resized PNG image.
 */
const resizeImageBase64 = (imageUrl: string, maxSize: number): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.src = imageUrl;
    img.onload = () => {
      let { width, height } = img;

      if (width > height) {
        if (width > maxSize) {
          height *= maxSize / width;
          width = maxSize;
        }
      } else {
        if (height > maxSize) {
          width *= maxSize / height;
          height = maxSize;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return reject(new Error('Could not get canvas context'));
      }
      ctx.drawImage(img, 0, 0, width, height);

      const dataUrl = canvas.toDataURL('image/png');
      const base64 = dataUrl.split(',')[1];
      resolve(base64);
    };
    img.onerror = (error) => {
      reject(new Error(`Failed to load image for resizing: ${error}`));
    };
  });
};

/**
 * Fetches an image from a URL and converts it to a base64 string.
 * @param url The URL of the image to convert.
 * @returns A promise that resolves with the base64 string of the image.
 */
const imageUrlToBase64 = async (url: string): Promise<string> => {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch image from ${url}. Status: ${response.status}`);
  }
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = (reader.result as string).split(',')[1];
      resolve(base64);
    };
    reader.onerror = (error) => reject(new Error(`FileReader error: ${error}`));
    reader.readAsDataURL(blob);
  });
};


export default function App() {
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [projectName, setProjectName] = useState<string>('');
  const [memeDescription, setMemeDescription] = useState<string>('');
  const [currentMemeTemplate, setCurrentMemeTemplate] = useState<MemeTemplate | null>(null);
  
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [generatedMeme, setGeneratedMeme] = useState<GeneratedMeme | null>(null);
  const [generatedVariation, setGeneratedVariation] = useState<string | null>(null);
  const [variationGenerationState, setVariationGenerationState] = useState<VariationGenerationState>({ loading: false, message: '' });
  const [gifGenerationState, setGifGenerationState] = useState<GifGenerationState>({ loading: false, message: '' });
  const [generatedGif, setGeneratedGif] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let messageInterval: any;
    if (variationGenerationState.loading) {
      let messageIndex = 0;
      setVariationGenerationState(prev => ({ ...prev, message: VARIATION_LOADING_MESSAGES[0] }));
      messageInterval = setInterval(() => {
        messageIndex = (messageIndex + 1) % VARIATION_LOADING_MESSAGES.length;
        setVariationGenerationState(prev => ({ ...prev, message: VARIATION_LOADING_MESSAGES[messageIndex] }));
      }, 3000);
    }
    return () => clearInterval(messageInterval);
  }, [variationGenerationState.loading]);

  useEffect(() => {
    let messageInterval: any;
    if (gifGenerationState.loading) {
      let messageIndex = 0;
      setGifGenerationState(prev => ({ ...prev, message: GIF_LOADING_MESSAGES[0] }));
      messageInterval = setInterval(() => {
        messageIndex = (messageIndex + 1) % GIF_LOADING_MESSAGES.length;
        setGifGenerationState(prev => ({ ...prev, message: GIF_LOADING_MESSAGES[messageIndex] }));
      }, 4000);
    }
    return () => clearInterval(messageInterval);
  }, [gifGenerationState.loading]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setLogoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setLogoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleGenerateMeme = useCallback(async () => {
    if (!logoFile || !projectName || !memeDescription) {
      setError('Пожалуйста, заполните все поля и загрузите логотип.');
      return;
    }
    setError(null);
    setAppState(AppState.GENERATING_MEME);
    setGeneratedMeme(null);
    setGeneratedVariation(null);
    setGeneratedGif(null);
    setCurrentMemeTemplate(null);
    
    try {
      const randomTemplate = memeTemplates[Math.floor(Math.random() * memeTemplates.length)];
      setCurrentMemeTemplate(randomTemplate);

      const templateBase64 = await imageUrlToBase64(randomTemplate.imageUrl);

      if (!logoPreview) throw new Error("Logo preview not available.");
      const base64Logo = logoPreview.split(',')[1];

      const result = await generateMeme(templateBase64, base64Logo, logoFile.type, projectName, memeDescription, randomTemplate.name);
      
      setGeneratedMeme(result);
      setAppState(AppState.MEME_GENERATED);
    } catch (err) {
      console.error(err);
      let errorMessage = 'Не удалось создать мем. Попробуйте еще раз.';
       if (err instanceof Error) {
        if (err.message.includes('Failed to fetch image')) {
            errorMessage = 'Не удалось загрузить случайный шаблон мема. Пожалуйста, попробуйте еще раз.';
        } else {
            errorMessage = err.message;
        }
      }
      setError(errorMessage);
      setAppState(AppState.ERROR);
    }
  }, [logoFile, projectName, memeDescription, logoPreview]);

  const handleGenerateVariation = useCallback(async () => {
    if (!generatedMeme) {
      setError('Сначала нужно сгенерировать мем.');
      return;
    }
    setError(null);
    setVariationGenerationState({ loading: true, message: VARIATION_LOADING_MESSAGES[0] });

    try {
      const resizedBase64 = await resizeImageBase64(generatedMeme.imageUrl, 512);
      const variationUrl = await generateMemeVariation(resizedBase64, memeDescription);
      setGeneratedVariation(variationUrl);
    } catch (err) {
      console.error(err);
      let errorMessage = 'Не удалось создать вариацию. Попробуйте еще раз.';
       if (err instanceof Error) {
        errorMessage = err.message;
      }
      setError(errorMessage);
    } finally {
      setVariationGenerationState({ loading: false, message: '' });
    }
  }, [generatedMeme, memeDescription]);

  const handleGenerateGif = useCallback(async () => {
    if (!generatedMeme) {
      setError('Сначала нужно сгенерировать мем.');
      return;
    }
    setError(null);
    setGeneratedGif(null);
    setGifGenerationState({ loading: true, message: GIF_LOADING_MESSAGES[0] });

    try {
      const resizedBase64 = await resizeImageBase64(generatedMeme.imageUrl, 512);
      const gifUrl = await generateGif(resizedBase64, memeDescription);
      setGeneratedGif(gifUrl);
    } catch (err) {
      console.error(err);
      let errorMessage = 'Не удалось создать GIF. Попробуйте еще раз.';
      if (err instanceof Error) {
        errorMessage = err.message;
      }
      setError(errorMessage);
    } finally {
      setGifGenerationState({ loading: false, message: '' });
    }
  }, [generatedMeme, memeDescription]);

  const isFormIncomplete = !logoFile || !projectName || !memeDescription;
  
  const Uploader = () => (
    <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-gray-600 border-dashed rounded-md">
      <div className="space-y-1 text-center">
        {logoPreview ? (
          <img src={logoPreview} alt="Logo Preview" className="mx-auto h-24 w-24 object-contain rounded-md" />
        ) : (
          <UploadIcon className="mx-auto h-12 w-12 text-gray-500" />
        )}
        <div className="flex text-sm text-gray-400">
          <label htmlFor="file-upload" className="relative cursor-pointer bg-gray-800 rounded-md font-medium text-indigo-400 hover:text-indigo-300 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-offset-gray-900 focus-within:ring-indigo-500 p-1">
            <span>Загрузить логотип</span>
            <input id="file-upload" name="file-upload" type="file" className="sr-only" onChange={handleFileChange} accept="image/*" />
          </label>
          <p className="pl-1">или перетащите</p>
        </div>
        <p className="text-xs text-gray-500">PNG, JPG, GIF до 10MB</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-900 text-gray-200 font-sans p-4 sm:p-6 md:p-8">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* --- LEFT COLUMN: CONTROLS --- */}
        <div className="flex flex-col gap-8">
            <header className="text-center">
              <div className="flex items-center justify-center gap-3 mb-2">
                <LogoIcon className="h-10 w-10 text-indigo-400"/>
                <h1 className="text-4xl sm:text-5xl font-bold tracking-tight bg-gradient-to-r from-purple-400 to-indigo-500 text-transparent bg-clip-text">
                  Фабрика Мемов
                </h1>
              </div>
              <p className="text-gray-400 text-lg">Создавайте вирусный контент в три клика</p>
            </header>

            <main className="space-y-6 bg-gray-800/50 p-6 rounded-2xl shadow-2xl shadow-indigo-500/10 backdrop-blur-sm border border-gray-700">
              <div>
                <label htmlFor="project-name" className="block text-sm font-medium text-gray-300 mb-1">Название проекта</label>
                <input
                  type="text"
                  id="project-name"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="Например, 'Космические хомяки'"
                  className="block w-full bg-gray-900/50 border-gray-600 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm p-3 placeholder-gray-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Логотип проекта</label>
                <Uploader />
              </div>

              <div>
                <label htmlFor="meme-description" className="block text-sm font-medium text-gray-300 mb-1">Описание мема</label>
                <textarea
                  id="meme-description"
                  rows={4}
                  value={memeDescription}
                  onChange={(e) => setMemeDescription(e.target.value)}
                  placeholder="Опишите идею для мема. Например: 'Кот в деловом костюме сидит за компьютером. Надпись: Когда дедлайн был вчера'"
                  className="block w-full bg-gray-900/50 border-gray-600 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm p-3 placeholder-gray-500"
                />
              </div>
              
              {error && <p className="text-red-400 text-center text-sm">{error}</p>}

              <button
                onClick={handleGenerateMeme}
                disabled={isFormIncomplete || appState === AppState.GENERATING_MEME}
                className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-indigo-500 disabled:bg-gray-600 disabled:cursor-not-allowed transition-all duration-300"
              >
                {appState === AppState.GENERATING_MEME ? (
                  <>
                    <Spinner />
                    <span>Магия в процессе...</span>
                  </>
                ) : (
                  <>
                    <WandIcon className="h-5 w-5"/>
                    <span>Создать Мем</span>
                  </>
                )}
              </button>
            </main>
        </div>
        
        {/* --- RIGHT COLUMN: OUTPUT --- */}
        <div className="lg:sticky lg:top-8 self-start">
            <div className="bg-gray-800/50 p-6 rounded-2xl shadow-lg border border-gray-700 w-full min-h-[600px] flex flex-col justify-center items-center">
                
                {!generatedMeme && appState !== AppState.GENERATING_MEME && appState !== AppState.ERROR && (
                    <div className="text-center text-gray-500 flex flex-col items-center gap-4">
                        <PhotoIcon className="h-16 w-16"/>
                        <h3 className="text-lg font-medium text-gray-300">Здесь появится ваш мем</h3>
                        <p className="max-w-xs">Заполните форму слева и нажмите "Создать Мем", чтобы увидеть магию.</p>
                    </div>
                )}

                {appState === AppState.GENERATING_MEME && (
                    <div className="text-center flex flex-col items-center gap-4">
                        <Spinner className="h-16 w-16" />
                        <p className="text-lg font-semibold text-gray-300">Магия в процессе...</p>
                        {currentMemeTemplate && <p className="text-center text-gray-400 mt-2 text-sm">Используем шаблон: {currentMemeTemplate.name}</p>}
                    </div>
                )}
                
                {appState === AppState.ERROR && !generatedMeme && (
                    <div className="text-center text-red-400 flex flex-col items-center gap-4">
                        <ExclamationTriangleIcon className="h-16 w-16" />
                        <h3 className="text-lg font-semibold">Не удалось создать мем</h3>
                        <p className="max-w-xs text-gray-400">{error}</p>
                    </div>
                )}

                {generatedMeme && (
                  <section className="w-full h-full flex flex-col">
                      <h2 className="text-xl font-semibold mb-2 text-center">Ваш шедевр готов!</h2>
                      {currentMemeTemplate && <p className="text-center text-gray-400 mb-4 text-sm">Шаблон: {currentMemeTemplate.name}</p>}
                      <div className="bg-gray-900 p-2 sm:p-4 rounded-lg flex-grow flex items-center justify-center">
                          <img src={generatedMeme.imageUrl} alt="Generated Meme" className="max-w-full max-h-[400px] object-contain rounded-md" />
                      </div>
                      <div className="mt-6 flex flex-col items-center gap-4">
                          <div className="w-full flex flex-col sm:flex-row gap-4">
                              <button
                                  onClick={handleGenerateVariation}
                                  disabled={variationGenerationState.loading || gifGenerationState.loading}
                                  className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-purple-500 disabled:bg-gray-600 disabled:text-gray-400 disabled:cursor-not-allowed transition-all duration-300"
                              >
                                  {variationGenerationState.loading ? (
                                      <>
                                          <Spinner />
                                          <span>{variationGenerationState.message}</span>
                                      </>
                                  ) : (
                                      <>
                                          <WandIcon className="h-5 w-5" />
                                          <span>Создать вариацию</span>
                                      </>
                                  )}
                              </button>
                               <button
                                  onClick={handleGenerateGif}
                                  disabled={gifGenerationState.loading || variationGenerationState.loading}
                                  className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-teal-500 disabled:bg-gray-600 disabled:text-gray-400 disabled:cursor-not-allowed transition-all duration-300"
                              >
                                  {gifGenerationState.loading ? (
                                      <>
                                          <Spinner />
                                          <span>{gifGenerationState.message}</span>
                                      </>
                                  ) : (
                                      <>
                                          <FilmIcon className="h-5 w-5" />
                                          <span>Сделать GIF-анимацию</span>
                                      </>
                                  )}
                              </button>
                          </div>

                          {generatedVariation && (
                              <div className="mt-4 w-full">
                                  <h3 className="text-lg font-semibold mb-2 text-center">А вот и вариация!</h3>
                                   <img src={generatedVariation} alt="Generated Meme Variation" className="w-full rounded-lg" />
                              </div>
                          )}
                          
                          {generatedGif && (
                              <div className="mt-4 w-full">
                                  <h3 className="text-lg font-semibold mb-2 text-center">Ваша GIF-анимация!</h3>
                                  <video src={generatedGif} autoPlay loop muted playsInline className="w-full rounded-lg" />
                              </div>
                          )}
                      </div>
                  </section>
                )}
            </div>
        </div>
      </div>
    </div>
  );
}