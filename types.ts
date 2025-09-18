export interface MemeTemplate {
  id: string;
  name: string;
  imageUrl: string;
}

export interface GeneratedMeme {
  imageUrl: string;
  base64: string;
}

export enum AppState {
  IDLE = 'IDLE',
  GENERATING_MEME = 'GENERATING_MEME',
  MEME_GENERATED = 'MEME_GENERATED',
  ERROR = 'ERROR',
}

export interface VariationGenerationState {
    loading: boolean;
    message: string;
}

export interface GifGenerationState {
    loading: boolean;
    message: string;
}