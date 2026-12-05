"use client";

import { useRef, useState } from "react";
import type { ChangeEvent, DragEvent, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, PageLayout, Text } from "@/components";
import {
  parseReceipt,
  ReceiptApiError,
} from "@/services/mock-receipt-api";
import ReceiptDropzone from "./components/ReceiptDropzone";

const acceptedFileTypes = ".pdf,.png";
const acceptedMimeTypes = ["application/pdf", "image/png"];
const acceptedExtensions = [".pdf", ".png"];
const maxFileSize = 10 * 1024 * 1024;

export default function UploadReceipt() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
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
      const receipt = await parseReceipt(selectedFile);
      router.push(`/edit-receipt/${receipt.receiptId}`);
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
    <PageLayout
      size="medium"
      centered
      className="px-6 py-12"
    >
        <header className="mb-8 text-center">
          <Text variant="eyebrow" className="mb-3">
            Reciptor
          </Text>
          <Text as="h1" variant="heading">
            Upload a receipt
          </Text>
          <Text variant="muted" className="mt-3">
            We&apos;ll read the receipt and list each product with its price.
          </Text>
        </header>

      <form onSubmit={handleSubmit}>
        <Card padding="lg">
          <ReceiptDropzone
            fileInputRef={fileInputRef}
            selectedFile={selectedFile}
            accept={acceptedFileTypes}
            onChange={handleFileChange}
            onDrop={handleDrop}
          />

          {error && (
            <Alert variant="error" className="mt-4 border-0 bg-transparent p-0 dark:bg-transparent">
              {error}
            </Alert>
          )}

          <Button
            type="submit"
            fullWidth
            size="lg"
            disabled={isParsing}
            className="mt-6"
          >
            {isParsing ? "Reading receipt..." : "Parse receipt"}
          </Button>
        </Card>
      </form>
    </PageLayout>
  );
}