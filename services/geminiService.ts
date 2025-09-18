import { GoogleGenAI, Modality, type GenerateContentResponse } from '@google/genai';
import type { GeneratedMeme } from '../types';

if (!process.env.API_KEY) {
    throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const throwBlockedError = (response: GenerateContentResponse) => {
    const blockReason = response.promptFeedback?.blockReason;
    if (blockReason) {
        console.error(`Request was blocked by API. Reason: ${blockReason}`, response.promptFeedback);
        throw new Error(`Запрос заблокирован: ${blockReason}. Попробуйте изменить описание мема, чтобы оно соответствовало правилам безопасности.`);
    }
}

export async function generateMeme(templateBase64: string, logoBase64: string, logoMimeType: string, projectName: string, memeDescription: string, templateName: string): Promise<GeneratedMeme> {
    const prompt = `
    Ты — эксперт по созданию вирусных мемов. Твоя задача — создать смешной мем для проекта, используя предоставленный шаблон и логотип.

    Информация о проекте:
    - Название: "${projectName}"
    - Название шаблона мема: "${templateName}"
    - Описание мема от пользователя: "${memeDescription}"

    Инструкции:
    1. Используй ПЕРВОЕ изображение (шаблон мема) как основу и фон для сцены. Не изменяй его кардинально.
    2. Возьми ВТОРОЕ изображение (логотип проекта) и органично, креативно впиши его в сцену мема. Логотип должен быть хорошо виден, но не выглядеть чужеродно.
    3. Добавь на мем текст, соответствующий описанию пользователя и названию проекта. Текст должен быть смешным, понятным и расположен в подходящем месте на шаблоне.
    4. Итоговый результат должен быть одним цельным изображением высокого качества. Не создавай текст отдельно от изображения.
    `;

    const response: GenerateContentResponse = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image-preview',
        contents: {
            parts: [
                {
                    inlineData: {
                        data: templateBase64,
                        mimeType: 'image/jpeg',
                    },
                },
                {
                    inlineData: {
                        data: logoBase64,
                        mimeType: logoMimeType,
                    },
                },
                {
                    text: prompt,
                },
            ],
        },
        config: {
            responseModalities: [Modality.IMAGE, Modality.TEXT],
        },
    });

    const { candidates } = response;
    
    throwBlockedError(response);

    if (!candidates || candidates.length === 0) {
        console.error('Invalid response from Gemini API: No candidates found.', response);
        throw new Error('API не вернул результат. Попробуйте еще раз или измените запрос.');
    }

    const candidate = candidates[0];

    if (!candidate.content || !candidate.content.parts) {
        console.error('Invalid response structure: content or parts missing.', candidate);
        throw new Error('Получен неверный или пустой ответ от API.');
    }


    for (const part of candidate.content.parts) {
        if (part.inlineData) {
            const base64ImageBytes: string = part.inlineData.data;
            const mimeType = part.inlineData.mimeType;
            return {
                imageUrl: `data:${mimeType};base64,${base64ImageBytes}`,
                base64: base64ImageBytes,
            };
        }
    }

    throw new Error('Не удалось получить изображение от API. Ответ не содержал картинку.');
}

export async function generateMemeVariation(memeBase64: string, memeDescription: string): Promise<string> {
    const prompt = `
    Твоя задача — взять существующий мем и создать его новую, смешную вариацию.
    Оригинальная идея мема была: "${memeDescription}".
    
    Инструкции:
    1. Внимательно изучи предоставленное изображение-мем.
    2. Создай его ремикс. Ты можешь изменить персонажей, фон, добавить неожиданные элементы или полностью переосмыслить сцену, сохраняя при этом дух оригинальной шутки.
    3. Будь креативным и смелым! Результат должен быть смешным и неожиданным.
    4. Вывод должен быть только одним изображением.
    `;

    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image-preview',
        contents: {
            parts: [
                {
                    inlineData: {
                        data: memeBase64,
                        mimeType: 'image/png', // The resizer function outputs PNG
                    },
                },
                { text: prompt },
            ],
        },
        config: {
            responseModalities: [Modality.IMAGE, Modality.TEXT],
        },
    });

    const { candidates } = response;

    throwBlockedError(response);

    if (!candidates || candidates.length === 0) {
        console.error('Invalid response from Gemini API: No candidates found.', response);
        throw new Error('API не вернул результат для вариации. Попробуйте еще раз.');
    }

    const candidate = candidates[0];

    if (!candidate.content || !candidate.content.parts) {
        console.error('Invalid variation response structure: content or parts missing.', candidate);
        throw new Error('Получен неверный или пустой ответ от API при создании вариации.');
    }

    for (const part of candidate.content.parts) {
        if (part.inlineData) {
            const base64ImageBytes: string = part.inlineData.data;
            const mimeType = part.inlineData.mimeType;
            return `data:${mimeType};base64,${base64ImageBytes}`;
        }
    }
    
    throw new Error('Не удалось получить изображение от API при создании вариации.');
}

/**
 * Converts a Blob object to a data URL string.
 * @param blob The blob to convert.
 * @returns A promise that resolves with the data URL.
 */
const blobToDataUrl = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
};


export async function generateGif(memeBase64: string, memeDescription: string): Promise<string> {
    console.log("Starting GIF generation...");

    const prompt = `
    Animate this meme. The core idea is: "${memeDescription}".
    Make it a short, funny, seamlessly looping video (like a GIF).
    Keep the original text and style of the meme if possible, but make the scene dynamic.
    `;

    try {
        let operation = await ai.models.generateVideos({
            model: 'veo-2.0-generate-001',
            prompt: prompt,
            image: {
                imageBytes: memeBase64,
                mimeType: 'image/png', // The input is always a PNG from our resizer
            },
            config: {
                numberOfVideos: 1
            }
        });

        console.log("Video generation operation started:", operation.name);

        // Poll for completion
        while (!operation.done) {
            console.log("Polling for video generation status... waiting 10 seconds.");
            await new Promise(resolve => setTimeout(resolve, 10000));
            operation = await ai.operations.getVideosOperation({ operation: operation });
            console.log("Current operation status:", operation);
        }

        console.log("Video generation operation finished.");

        if (operation.error) {
            console.error("Video generation failed with an error:", operation.error);
            // FIX: Add type guard to ensure `operation.error.message` is a string before calling `.includes()`
            if (operation.error.code === 429 || (typeof operation.error.message === 'string' && operation.error.message.includes('quota'))) {
                 throw new Error('Лимит на создание GIF исчерпан. Пожалуйста, попробуйте позже.');
            }
            // FIX: Cast `operation.error.message` to string to avoid type error in template literal.
            throw new Error(`Ошибка при создании GIF: ${String(operation.error.message)}`);
        }
        
        const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;

        if (!downloadLink) {
            console.error("No download link found in the operation response.", operation.response);
            throw new Error('Не удалось получить ссылку на сгенерированный GIF от API.');
        }

        console.log("Fetching generated video from:", downloadLink);

        // The download link requires the API key
        const videoResponse = await fetch(`${downloadLink}&key=${process.env.API_KEY}`);
        
        if (!videoResponse.ok) {
            throw new Error(`Failed to download the generated video. Status: ${videoResponse.status}`);
        }

        const videoBlob = await videoResponse.blob();
        
        console.log("Converting video blob to data URL...");
        const dataUrl = await blobToDataUrl(videoBlob);
        console.log("GIF generation successful.");
        
        return dataUrl;

    } catch (error) {
        console.error("An unexpected error occurred during GIF generation:", error);
        if (error instanceof Error) {
            let errorMessage = error.message;

            // Handle quota errors which might come as JSON strings in the message
            if (errorMessage.includes('RESOURCE_EXHAUSTED') || errorMessage.includes('quota exceeded')) {
                throw new Error('Лимит на создание GIF исчерпан. Пожалуйста, попробуйте позже.');
            }
            
            // Check for other JSON-formatted errors
            try {
                if (errorMessage.trim().startsWith('{')) {
                    const parsedError = JSON.parse(errorMessage);
                    if (parsedError.error && parsedError.error.message) {
                        errorMessage = parsedError.error.message;
                    }
                }
            } catch (e) {
                // Not a JSON error, proceed with the original message.
            }

            throw new Error(`Произошла непредвиденная ошибка при создании GIF: ${errorMessage}`);
        }
        throw new Error('Произошла неизвестная ошибка при создании GIF.');
    }
}