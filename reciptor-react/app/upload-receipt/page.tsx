"use client";

import { useRef, useState } from "react";
import type { ChangeEvent, DragEvent, FormEvent } from "react";
import {
  parseReceipt,
  ReceiptApiError,
} from "@/services/mock-receipt-api";
import type { ParsedReceipt } from "@/services/mock-receipt-api";
import Table from "@/components/Table";

const acceptedFileTypes = ".pdf,.png";
const acceptedMimeTypes = ["application/pdf", "image/png"];
const acceptedExtensions = [".pdf", ".png"];
const maxFileSize = 10 * 1024 * 1024;

export default function UploadReceipt() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [receipt, setReceipt] = useState<ParsedReceipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);

  function selectFile(file: File | undefined) {
    if (!file) return;

    const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    if (
      !acceptedExtensions.includes(extension) ||
      (file.type && !acceptedMimeTypes.includes(file.type))
    ) {
      setSelectedFile(null);
      setError("Please choose a PDF or PNG file.");
      return;
    }

    if (file.size > maxFileSize) {
      setSelectedFile(null);
      setError("Please choose a file smaller than 10 MB.");
      return;
    }

    setSelectedFile(file);
    setReceipt(null);
    setError(null);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    selectFile(event.target.files?.[0]);
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    selectFile(event.dataTransfer.files[0]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedFile) {
      setError("Select a receipt before continuing.");
      return;
    }

    setError(null);
    setIsParsing(true);

    try {
      setReceipt(await parseReceipt(selectedFile));
    } catch (error) {
      setError(
        error instanceof ReceiptApiError
          ? error.message
          : "We couldn't parse this receipt. Please try again.",
      );
    } finally {
      setIsParsing(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center bg-zinc-50 px-6 py-12 font-sans dark:bg-black">
      <div className="w-full max-w-xl">
        <div className="mb-8 text-center">
          <p className="mb-3 text-sm font-medium uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
            Reciptor
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Upload a receipt
          </h1>
          <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
            We&apos;ll read the receipt and list each product with its price.
          </p>
        </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
      >
        <label
          htmlFor="receipt-file"
          onDragOver={(event) => event.preventDefault()}
          onDrop={handleDrop}
          className="flex cursor-pointer flex-col items-center rounded-xl border border-dashed border-zinc-300 px-6 py-10 text-center transition-colors hover:border-zinc-500 dark:border-zinc-700 dark:hover:border-zinc-500"
        >
          <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-xl dark:bg-zinc-900">
            ↑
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
            accept={acceptedFileTypes}
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>

        {error && (
          <p className="mt-4 text-sm text-red-600 dark:text-red-400" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isParsing}
          className="mt-6 w-full rounded-lg bg-zinc-900 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          {isParsing ? "Reading receipt..." : "Parse receipt"}
        </button>
      </form>

      {receipt && <Table receipt={receipt} />}
      </div>
    </main>
  );
}