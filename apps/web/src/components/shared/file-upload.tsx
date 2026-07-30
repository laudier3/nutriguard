'use client';

import { useState, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Upload, X, File, Image, FileText, FileArchive, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface UploadedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  url?: string;
  progress: number;
  status: 'uploading' | 'done' | 'error';
}

interface FileUploadProps {
  onUploadComplete?: (files: UploadedFile[]) => void;
  maxFiles?: number;
  maxSize?: number; // in MB
  accept?: string;
  folder?: string;
  className?: string;
}

export function FileUpload({
  onUploadComplete,
  maxFiles = 5,
  maxSize = 10,
  accept = '*/*',
  folder = 'general',
  className,
}: FileUploadProps) {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const getFileIcon = (type: string) => {
    if (type.startsWith('image/')) return Image;
    if (type.startsWith('text/')) return FileText;
    if (type.includes('pdf')) return FileText;
    if (type.includes('zip') || type.includes('rar')) return FileArchive;
    return File;
  };

  const uploadFile = async (file: File): Promise<UploadedFile> => {
    const id = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const uploadedFile: UploadedFile = {
      id,
      name: file.name,
      size: file.size,
      type: file.type,
      progress: 0,
      status: 'uploading',
    };

    // Simulate upload progress
    for (let progress = 0; progress <= 100; progress += Math.random() * 30) {
      await new Promise((r) => setTimeout(r, 200));
      uploadedFile.progress = Math.min(progress, 100);
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...uploadedFile } : f)));
    }

    uploadedFile.status = 'done';
    uploadedFile.progress = 100;
    uploadedFile.url = `https://fake-s3.local/${folder}/${id}/${file.name}`;

    return uploadedFile;
  };

  const handleFiles = useCallback(
    async (newFiles: FileList | File[]) => {
      const fileArray = Array.from(newFiles);

      if (files.length + fileArray.length > maxFiles) {
        toast.error(`Máximo de ${maxFiles} arquivos`);
        return;
      }

      const oversized = fileArray.find((f) => f.size > maxSize * 1024 * 1024);
      if (oversized) {
        toast.error(`Arquivo ${oversized.name} excede ${maxSize}MB`);
        return;
      }

      const newUploads = fileArray.map((f) => ({
        id: `${Date.now()}-${Math.random()}`,
        name: f.name,
        size: f.size,
        type: f.type,
        progress: 0,
        status: 'uploading' as const,
      }));

      setFiles((prev) => [...prev, ...newUploads]);

      const results: UploadedFile[] = [];
      for (const file of fileArray) {
        const result = await uploadFile(file);
        results.push(result);
        setFiles((prev) => prev.map((f) => (f.name === result.name && f.status === 'uploading' ? result : f)));
      }

      onUploadComplete?.(results);
    },
    [files.length, maxFiles, maxSize, onUploadComplete],
  );

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  return (
    <div className={cn('space-y-3', className)}>
      {/* Drop zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setIsDragOver(false); handleFiles(e.dataTransfer.files); }}
        onClick={() => inputRef.current?.click()}
        className={cn(
          'relative flex flex-col items-center justify-center gap-2 p-8 rounded-xl border-2 border-dashed transition-all cursor-pointer',
          isDragOver ? 'border-primary bg-primary/5 scale-[1.02]' : 'border-border hover:border-primary/50 hover:bg-muted/50',
        )}
      >
        <motion.div
          animate={{ y: isDragOver ? -5 : 0, scale: isDragOver ? 1.1 : 1 }}
          className="flex flex-col items-center gap-2"
        >
          <div className={cn('flex items-center justify-center w-14 h-14 rounded-2xl', isDragOver ? 'bg-primary text-white' : 'bg-muted text-muted-foreground')}>
            <Upload className="h-7 w-7" />
          </div>
          <p className="text-sm font-medium text-foreground">
            {isDragOver ? 'Solte os arquivos aqui' : 'Arraste arquivos ou clique para enviar'}
          </p>
          <p className="text-xs text-muted-foreground">
            Máximo {maxFiles} arquivos · Até {maxSize}MB cada
          </p>
        </motion.div>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={accept}
          onChange={(e) => e.target.files && handleFiles(e.target.files)}
          className="hidden"
        />
      </div>

      {/* File list */}
      <AnimatePresence>
        {files.map((file) => {
          const Icon = getFileIcon(file.type);
          return (
            <motion.div
              key={file.id}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/30">
                <div className={cn(
                  'flex items-center justify-center w-10 h-10 rounded-lg',
                  file.status === 'done' ? 'bg-success/10' : file.status === 'error' ? 'bg-destructive/10' : 'bg-muted',
                )}>
                  {file.status === 'uploading' ? (
                    <Loader2 className="h-5 w-5 text-primary animate-spin" />
                  ) : file.status === 'done' ? (
                    <CheckCircle2 className="h-5 w-5 text-success" />
                  ) : file.status === 'error' ? (
                    <AlertTriangle className="h-5 w-5 text-destructive" />
                  ) : (
                    <Icon className="h-5 w-5 text-muted-foreground" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{file.name}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs text-muted-foreground">{formatSize(file.size)}</span>
                    {file.status === 'uploading' && (
                      <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden max-w-[100px]">
                        <div
                          className="h-full bg-primary rounded-full transition-all duration-300"
                          style={{ width: `${file.progress}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); removeFile(file.id); }}
                  className="flex items-center justify-center w-7 h-7 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
