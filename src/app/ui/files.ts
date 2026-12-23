/** Arquivos escolhidos em um <input type="file">, já limpando o campo para poder repetir */
export function pickedFiles(event: Event): File[] {
  const input = event.target as HTMLInputElement;
  const files = [...(input.files ?? [])];
  input.value = '';
  return files;
}

/** Imagens coladas ou arrastadas */
export function imagesOf(data: DataTransfer | null): File[] {
  return [...(data?.files ?? [])].filter((f) => f.type.startsWith('image/'));
}
