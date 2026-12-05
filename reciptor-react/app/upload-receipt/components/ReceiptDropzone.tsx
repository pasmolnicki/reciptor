import type { ChangeEvent, DragEvent, RefObject } from "react";
import { Icon } from "@/components";

type ReceiptDropzoneProps = {
  fileInputRef: RefObject<HTMLInputElement | null>;
  selectedFile: File | null;
  accept: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onDrop: (event: DragEvent<HTMLLabelElement>) => void;
};

export default function ReceiptDropzone({
  fileInputRef,
  selectedFile,
  accept,
  onChange,
  onDrop,
}: ReceiptDropzoneProps) {
  return (
    <label
      htmlFor="receipt-file"
      onDragOver={(event) => event.preventDefault()}
      onDrop={onDrop}
      className="flex cursor-pointer flex-col items-center rounded-xl border border-dashed border-zinc-300 px-6 py-10 text-center transition-colors hover:border-zinc-500 dark:border-zinc-700 dark:hover:border-zinc-500"
    >
      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-900">
        <Icon name="upload" size={22} />
      </span>
      <span className="font-medium text-zinc-900 dark:text-zinc-100">
        {selectedFile ? selectedFile.name : "Choose a receipt to upload"}
      </span>
      <span className="mt-2 text-sm text-zinc-500">
        Drop it here or click to browse
      </span>
      <span className="mt-4 text-xs text-zinc-400">PDF or PNG, up to 10 MB</span>
      <input
        ref={fileInputRef}
        id="receipt-file"
        type="file"
        accept={accept}
        onChange={onChange}
        className="sr-only"
      />
    </label>
  );
}
