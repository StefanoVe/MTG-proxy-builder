import { useRef, useState } from 'react';
import { errorMessage } from '../../shared/i18n.js';
import { maxDecorations } from '../../shared/model.js';
import type { FrameDecoration, TemplateAppearance } from '../../shared/model.js';
import { importFrameArtwork } from '../frame-artwork.js';
import { useI18n } from '../i18n.js';
import type { AppearanceUpdate } from './types.js';

/** The decoration layers of a frame and the state of the list that edits them. */
export function useDecorationLayers({ appearance, patch, change }: {
  appearance: TemplateAppearance;
  patch: (values: Partial<TemplateAppearance>) => void;
  change: (update: AppearanceUpdate) => void;
}) {
  const { t, locale } = useI18n();
  const [selectedLayer, setSelectedLayer] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; value: string }>();
  const renameDone = useRef(false);
  const [removing, setRemoving] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [opaqueAssets, setOpaqueAssets] = useState<ReadonlySet<string>>(() => new Set());

  const decorations = appearance.decorations ?? [];
  const decoration = decorations.find(item => item.id === selectedLayer);
  const removingLayer = decorations.find(item => item.id === removing);
  const importDisabled = uploading || decorations.length >= maxDecorations;
  const opaqueWarning = !!decoration && decoration.tint !== 'original' && decoration.source.kind === 'image'
    && opaqueAssets.has(decoration.source.asset);

  function editDecoration(values: Partial<FrameDecoration>) {
    if (!decoration) return;
    change(previous => ({
      ...previous, decorations: previous.decorations?.map(item => item.id === decoration.id ? { ...item, ...values } : item)
    }));
  }

  function addLayer(entry: FrameDecoration) {
    change(previous => {
      const layers = previous.decorations ?? [];
      return layers.length < maxDecorations ? { ...previous, decorations: [...layers, entry] } : previous;
    });
    setSelectedLayer(entry.id);
  }

  async function upload(file: File) {
    if (importDisabled) return;
    setUploading(true);
    setUploadError('');
    try {
      const asset = await importFrameArtwork(file);
      if (!asset.alpha) setOpaqueAssets(current => new Set(current).add(asset.id));
      addLayer({
        id: crypto.randomUUID(), name: asset.name, source: { kind: 'image', asset: asset.id },
        rect: { x: 3, y: 3, w: 94, h: 94 }, opacity: 1, color: '#fff8ea', fit: 'contain', tint: 'original'
      });
    } catch (error) {
      setUploadError(error instanceof Error ? errorMessage(error, locale) : t('decorationImportFailed'));
    } finally {
      setUploading(false);
    }
  }

  function shiftLayer(index: number, step: number) {
    const next = [...decorations];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    patch({ decorations: next });
  }

  function startRename(item: FrameDecoration) {
    renameDone.current = false;
    setRenaming({ id: item.id, value: item.name });
  }

  function finishRename(commit: boolean) {
    const edit = renaming;
    if (!edit || renameDone.current) return;
    renameDone.current = true;
    setRenaming(undefined);
    const name = edit.value.trim().slice(0, 255);
    if (!commit || !name) return;
    change(previous => ({
      ...previous, decorations: previous.decorations?.map(item => item.id === edit.id ? { ...item, name } : item)
    }));
  }

  function removeLayer(id: string) {
    patch({ decorations: decorations.filter(layer => layer.id !== id) });
    if (selectedLayer === id) setSelectedLayer('');
    setRemoving(undefined);
  }

  /** Clears the selection, the rename and the error, for when the frame changes or is reset. */
  function clear() {
    setSelectedLayer(''); setUploadError(''); setRenaming(undefined); setRemoving(undefined);
  }

  return {
    decorations, decoration, selectedLayer, setSelectedLayer, renaming, setRenaming, removing, setRemoving, removingLayer,
    uploading, uploadError, importDisabled, opaqueWarning,
    editDecoration, upload, shiftLayer, startRename, finishRename, removeLayer, clear
  };
}

export type DecorationLayers = ReturnType<typeof useDecorationLayers>;
