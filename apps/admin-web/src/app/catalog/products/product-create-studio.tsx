'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import { OpsIcon } from '../../../components/ops/ops-icon';
import { productWorkspace as styles } from '../../../components/pilot/corporate-legacy-styles/product-workspace';
import { parseTryMajorToMinor } from '../../../lib/catalog-ops';
import {
  validateProductCreate,
  type ProductCreateField,
} from '../../../lib/product-form-validation';

type Category = { id: string; name: string };

export type ProductCreateStudioProps = {
  categories: Category[];
  busy: boolean;
  create: {
    name: string;
    setName: (value: string) => void;
    slug: string;
    setSlug: (value: string) => void;
    description: string;
    setDescription: (value: string) => void;
    priceMajor: string;
    setPriceMajor: (value: string) => void;
    categoryId: string;
    setCategoryId: (value: string) => void;
    displayOrder: string;
    setDisplayOrder: (value: string) => void;
    slugLocked: boolean;
    followName: () => void;
  };
  onClose: () => void;
  onCreate: () => Promise<void>;
};

const CREATE_FIELD_FOCUS_ORDER: ProductCreateField[] = [
  'name',
  'slug',
  'categoryId',
  'basePriceMajor',
  'displayOrder',
  'description',
];

function formatEditorTry(minor: string): string {
  return `${new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(minor) / 100)} ₺`;
}

export function ProductCreateStudio(props: ProductCreateStudioProps): ReactElement {
  const record = props.create;
  const [submitted, setSubmitted] = useState(false);
  const fieldRefs = useRef<
    Partial<
      Record<
        ProductCreateField,
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null
      >
    >
  >({});

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const draft = useMemo(
    () => ({
      name: record.name,
      slug: record.slug,
      description: record.description,
      categoryId: record.categoryId,
      basePriceMajor: record.priceMajor,
      displayOrder: record.displayOrder,
    }),
    [
      record.name,
      record.slug,
      record.description,
      record.categoryId,
      record.priceMajor,
      record.displayOrder,
    ],
  );

  const fieldErrors = useMemo(() => validateProductCreate(draft), [draft]);
  const visibleErrors = submitted ? fieldErrors : {};
  const minor = parseTryMajorToMinor(record.priceMajor);
  const categoryName =
    props.categories.find((category) => category.id === record.categoryId)?.name ?? 'Kategori seçin';
  const productName = record.name.trim() || 'Yeni ürün';
  const previewPrice = minor ? formatEditorTry(minor) : null;

  const focusFirstInvalid = (errors: Partial<Record<ProductCreateField, string>>) => {
    for (const field of CREATE_FIELD_FOCUS_ORDER) {
      if (errors[field]) {
        fieldRefs.current[field]?.focus();
        return;
      }
    }
  };

  const submit = () => {
    const next = validateProductCreate(draft);
    setSubmitted(true);
    if (Object.keys(next).length > 0) {
      focusFirstInvalid(next);
      return;
    }
    void props.onCreate();
  };

  return (
    <div className={styles.editorOverlay}>
      <button
        type="button"
        className={styles.editorBackdrop}
        aria-label="Ürün oluşturmayı kapat"
        onClick={props.onClose}
        disabled={props.busy}
      />
      <section
        className={styles.editorWindow}
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-create-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !props.busy) props.onClose();
        }}
      >
        <header className={styles.editorHeader}>
          <div className={styles.editorTitlebar}>
            <h2 id="product-create-title" title={productName}>
              Yeni katalog ürünü
            </h2>
            <p className={styles.editorTitleFacts}>
              <span>{categoryName}</span>
              {record.slug.trim() ? (
                <>
                  <i />
                  <span>{record.slug.trim()}</span>
                </>
              ) : null}
            </p>
          </div>
          <div className={styles.editorHeaderActions}>
            <span className={`${styles.editorStatus} ${styles.editorStatusLive}`}>
              <i /> Kayıt sonrası vitrinde
            </span>
            <button
              type="button"
              className={styles.editorClose}
              aria-label="Ürün oluşturmayı kapat"
              onClick={props.onClose}
              disabled={props.busy}
            >
              <OpsIcon name="close" />
            </button>
          </div>
        </header>

        <div className={styles.editorWorkspace}>
          <aside className={styles.editorRail}>
            <nav className={styles.editorNav} aria-label="Yeni ürün adımları">
              <button type="button" className={styles.editorNavActive} disabled>
                <OpsIcon name="inventory_2" />
                <span>
                  <strong>Kayıt bilgileri</strong>
                  <small>Ad, katalog ve metin</small>
                </span>
              </button>
            </nav>
            <p className={styles.editorRailNote}>
              Ürün kaydedildikten sonra düzenleme ekranından görsel ekleyebilirsiniz.
            </p>
          </aside>

          <div className={styles.editorMain}>
            <div className={styles.editorDetailsGrid}>
              <div className={styles.editorBento}>
                <section className={`${styles.editorCard} ${styles.bentoIdentity}`}>
                  <div className={styles.editorSectionHeading}>
                    <h3>Kimlik</h3>
                  </div>
                  <div className={styles.editorFields}>
                    <label
                      className={`${styles.editorField} ${styles.fieldWide}`}
                      data-invalid={visibleErrors.name ? 'true' : undefined}
                    >
                      <span>
                        <span>
                          Ürün adı <i>*</i>
                        </span>
                        <em>
                          {record.name.length}
                          <span aria-hidden="true"> / 128</span>
                        </em>
                      </span>
                      <input
                        ref={(node) => {
                          fieldRefs.current.name = node;
                        }}
                        autoFocus
                        value={record.name}
                        maxLength={128}
                        disabled={props.busy}
                        aria-invalid={visibleErrors.name ? true : undefined}
                        aria-describedby={visibleErrors.name ? 'create-error-name' : undefined}
                        onChange={(event) => record.setName(event.target.value)}
                        placeholder="Örn. Double Smash Burger"
                      />
                      {visibleErrors.name ? (
                        <small className={styles.fieldError} id="create-error-name" role="alert">
                          <OpsIcon name="error" />
                          {visibleErrors.name}
                        </small>
                      ) : null}
                    </label>
                    <label
                      className={`${styles.editorField} ${styles.fieldWide}`}
                      data-invalid={visibleErrors.slug ? 'true' : undefined}
                    >
                      <span>
                        <span>
                          Mağaza adresi <i>*</i>
                        </span>
                        {record.slugLocked ? (
                          <button
                            type="button"
                            className={styles.editorSlugFollow}
                            onClick={record.followName}
                            disabled={props.busy}
                          >
                            Ada bağla
                          </button>
                        ) : (
                          <em>
                            {record.slug.length}
                            <span aria-hidden="true"> / 128</span>
                          </em>
                        )}
                      </span>
                      <input
                        ref={(node) => {
                          fieldRefs.current.slug = node;
                        }}
                        value={record.slug}
                        maxLength={128}
                        disabled={props.busy}
                        spellCheck={false}
                        autoCapitalize="off"
                        aria-invalid={visibleErrors.slug ? true : undefined}
                        aria-describedby={
                          visibleErrors.slug ? 'create-error-slug' : 'create-hint-slug'
                        }
                        onChange={(event) => record.setSlug(event.target.value)}
                        placeholder="double-smash-burger"
                      />
                      {visibleErrors.slug ? (
                        <small className={styles.fieldError} id="create-error-slug" role="alert">
                          <OpsIcon name="error" />
                          {visibleErrors.slug}
                        </small>
                      ) : (
                        <small className={styles.fieldHint} id="create-hint-slug">
                          {record.slugLocked
                            ? 'Adreste elle değişiklik yaptınız.'
                            : 'Adı yazdıkça dolar. Kayıttan sonra sabitlenir.'}
                        </small>
                      )}
                    </label>
                  </div>
                </section>

                <section className={`${styles.editorCard} ${styles.bentoTaxonomy}`}>
                  <div className={styles.editorSectionHeading}>
                    <h3>Katalog</h3>
                  </div>
                  <div className={styles.editorFields}>
                    <label
                      className={`${styles.editorField} ${styles.fieldWide}`}
                      data-invalid={visibleErrors.categoryId ? 'true' : undefined}
                    >
                      <span>
                        Kategori <i>*</i>
                      </span>
                      {props.categories.length === 0 ? (
                        <p className={styles.fieldHint}>
                          Katalogda kategori yok. Önce{' '}
                          <a href="/catalog/categories">kategori oluşturun</a>.
                        </p>
                      ) : (
                        <select
                          ref={(node) => {
                            fieldRefs.current.categoryId = node;
                          }}
                          value={record.categoryId}
                          disabled={props.busy}
                          aria-invalid={visibleErrors.categoryId ? true : undefined}
                          aria-describedby={
                            visibleErrors.categoryId ? 'create-error-category' : undefined
                          }
                          onChange={(event) => record.setCategoryId(event.target.value)}
                        >
                          <option value="" disabled>
                            Kategori seçin
                          </option>
                          {props.categories.map((category) => (
                            <option key={category.id} value={category.id}>
                              {category.name}
                            </option>
                          ))}
                        </select>
                      )}
                      {visibleErrors.categoryId ? (
                        <small
                          className={styles.fieldError}
                          id="create-error-category"
                          role="alert"
                        >
                          <OpsIcon name="error" />
                          {visibleErrors.categoryId}
                        </small>
                      ) : null}
                    </label>
                    <label
                      className={styles.editorField}
                      data-invalid={visibleErrors.displayOrder ? 'true' : undefined}
                    >
                      <span>Gösterim sırası</span>
                      <input
                        ref={(node) => {
                          fieldRefs.current.displayOrder = node;
                        }}
                        value={record.displayOrder}
                        inputMode="numeric"
                        disabled={props.busy}
                        aria-invalid={visibleErrors.displayOrder ? true : undefined}
                        aria-describedby={
                          visibleErrors.displayOrder
                            ? 'create-error-order'
                            : 'create-hint-order'
                        }
                        onChange={(event) => record.setDisplayOrder(event.target.value)}
                        placeholder="0"
                      />
                      {visibleErrors.displayOrder ? (
                        <small className={styles.fieldError} id="create-error-order" role="alert">
                          <OpsIcon name="error" />
                          {visibleErrors.displayOrder}
                        </small>
                      ) : (
                        <small className={styles.fieldHint} id="create-hint-order">
                          Küçük sayı listede daha üstte durur.
                        </small>
                      )}
                    </label>
                    <label
                      className={styles.editorField}
                      data-invalid={visibleErrors.basePriceMajor ? 'true' : undefined}
                    >
                      <span>
                        Baz fiyat <i>*</i>
                      </span>
                      <div className={styles.editorMoneyField}>
                        <b>₺</b>
                        <input
                          ref={(node) => {
                            fieldRefs.current.basePriceMajor = node;
                          }}
                          value={record.priceMajor}
                          inputMode="decimal"
                          disabled={props.busy}
                          aria-invalid={visibleErrors.basePriceMajor ? true : undefined}
                          aria-describedby={
                            visibleErrors.basePriceMajor
                              ? 'create-error-price'
                              : 'create-hint-price'
                          }
                          onChange={(event) => record.setPriceMajor(event.target.value)}
                          placeholder="129,90"
                        />
                        <small>TRY</small>
                      </div>
                      {visibleErrors.basePriceMajor ? (
                        <small className={styles.fieldError} id="create-error-price" role="alert">
                          <OpsIcon name="error" />
                          {visibleErrors.basePriceMajor}
                        </small>
                      ) : (
                        <small className={styles.fieldHint} id="create-hint-price">
                          İki kuruş basamağı; kayıt kuruş cinsinden saklanır.
                        </small>
                      )}
                    </label>
                  </div>
                </section>

                <section className={`${styles.editorCard} ${styles.bentoContent}`}>
                  <div className={styles.editorSectionHeading}>
                    <h3>Müşteri metni</h3>
                  </div>
                  <div className={styles.editorFields}>
                    <label
                      className={`${styles.editorField} ${styles.fieldWide}`}
                      data-invalid={visibleErrors.description ? 'true' : undefined}
                    >
                      <span>
                        <span>Açıklama</span>
                        <em>
                          {record.description.length}
                          <span aria-hidden="true"> / 2048</span>
                        </em>
                      </span>
                      <textarea
                        ref={(node) => {
                          fieldRefs.current.description = node;
                        }}
                        value={record.description}
                        maxLength={2048}
                        rows={4}
                        disabled={props.busy}
                        aria-invalid={visibleErrors.description ? true : undefined}
                        aria-describedby={
                          visibleErrors.description ? 'create-error-description' : undefined
                        }
                        onChange={(event) => record.setDescription(event.target.value)}
                        placeholder="İçerik ve öne çıkan özellikleri yazın."
                      />
                      {visibleErrors.description ? (
                        <small
                          className={styles.fieldError}
                          id="create-error-description"
                          role="alert"
                        >
                          <OpsIcon name="error" />
                          {visibleErrors.description}
                        </small>
                      ) : null}
                    </label>
                  </div>
                </section>
              </div>

              <aside className={styles.editorPreview}>
                <div className={styles.publishToggle}>
                  <div>
                    <strong>Vitrine hazır</strong>
                    <small>Oluşturulan ürün mağazada görünür; görsel sonra eklenir.</small>
                  </div>
                </div>
                <div className={styles.editorPreviewCard}>
                  <div className={styles.editorPreviewImage}>
                    <OpsIcon name="fastfood" />
                  </div>
                  <span className={styles.editorPreviewCategory}>{categoryName}</span>
                  <h3>{productName}</h3>
                  <p>{record.description.trim() || 'Açıklama vitrinde burada görünür.'}</p>
                  <div className={styles.editorPreviewPrice}>
                    <strong>{previewPrice ?? 'Fiyat girin'}</strong>
                    <span>vitrin fiyatı</span>
                  </div>
                </div>
                <div className={styles.editorRecordFacts}>
                  <span>
                    <i>SIRA</i>
                    <code>{record.displayOrder.trim() || '0'}</code>
                  </span>
                  <span>
                    <i>PARA</i>
                    <code>TRY</code>
                  </span>
                  <span>
                    <i>GÖRSEL</i>
                    <code>Kayıt sonrası</code>
                  </span>
                </div>
              </aside>
            </div>
          </div>
        </div>

        <footer className={styles.editorFooter}>
          <div className={styles.editorFooterLeading}>
            <span className={styles.editorSaved}>
              <i /> Menü adresi katalogda tekil olmalıdır.
            </span>
          </div>
          <div className={styles.editorFooterActions}>
            <button
              type="button"
              className={styles.editorCancel}
              onClick={props.onClose}
              disabled={props.busy}
            >
              Vazgeç
            </button>
            <button
              type="button"
              className={styles.editorSave}
              onClick={submit}
              disabled={props.busy}
            >
              {props.busy ? 'Oluşturuluyor…' : 'Ürünü oluştur'}
              {!props.busy ? <OpsIcon name="arrow_forward" /> : null}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}