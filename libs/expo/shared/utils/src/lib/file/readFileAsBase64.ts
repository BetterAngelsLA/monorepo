import { File } from 'expo-file-system';

export async function readFileAsBase64(fileUri: string): Promise<string> {
  return new File(fileUri).base64();
}
