
"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Package,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type MaterialFormProps = {
  companyId: string;
};

type Category = {
  id: string;
  name: string;
};

type Subcategory = {
  id: string;
  name: string;
  category_id: string;
};

type SelectedImage = {
  file: File;
  preview: string;
};

type StateOption = {
  uf: string;
  name: string;
};

type CityOption = {
  id: number;
  nome: string;
};

const MAX_IMAGES = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const BRAZILIAN_STATES: StateOption[] = [
  { uf: "AC", name: "Acre" },
  { uf: "AL", name: "Alagoas" },
  { uf: "AP", name: "Amapá" },
  { uf: "AM", name: "Amazonas" },
  { uf: "BA", name: "Bahia" },
  { uf: "CE", name: "Ceará" },
  { uf: "DF", name: "Distrito Federal" },
  { uf: "ES", name: "Espírito Santo" },
  { uf: "GO", name: "Goiás" },
  { uf: "MA", name: "Maranhão" },
  { uf: "MT", name: "Mato Grosso" },
  { uf: "MS", name: "Mato Grosso do Sul" },
  { uf: "MG", name: "Minas Gerais" },
  { uf: "PA", name: "Pará" },
  { uf: "PB", name: "Paraíba" },
  { uf: "PR", name: "Paraná" },
  { uf: "PE", name: "Pernambuco" },
  { uf: "PI", name: "Piauí" },
  { uf: "RJ", name: "Rio de Janeiro" },
  { uf: "RN", name: "Rio Grande do Norte" },
  { uf: "RS", name: "Rio Grande do Sul" },
  { uf: "RO", name: "Rondônia" },
  { uf: "RR", name: "Roraima" },
  { uf: "SC", name: "Santa Catarina" },
  { uf: "SP", name: "São Paulo" },
  { uf: "SE", name: "Sergipe" },
  { uf: "TO", name: "Tocantins" },
];

export default function MaterialForm({ companyId }: MaterialFormProps) {
  const router = useRouter();

  const [loading, setLoading] = useState(false);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingCities, setLoadingCities] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [images, setImages] = useState<SelectedImage[]>([]);
  const [cities, setCities] = useState<CityOption[]>([]);

  const [form, setForm] = useState({
    material_name: "",
    category: "",
    category_id: "",
    subcategory: "",
    description: "",
    quantity_kg: "",
    price: "",
    pricing_type: "fixed",
    pickup_available: true,
    delivery_available: false,
    city: "",
    state: "",
  });

  const inputClass =
    "mt-2 w-full rounded-xl border border-[#DDE6DF] bg-white px-4 py-3 text-sm text-[#153D32] outline-none transition placeholder:text-[#A0AAA3] focus:border-[#27845B] focus:ring-2 focus:ring-[#27845B]/10 disabled:cursor-not-allowed disabled:bg-[#F6F8F6] disabled:text-[#9AA69E]";

  const labelClass = "text-sm font-semibold text-[#385348]";

  useEffect(() => {
    let active = true;

    async function loadCategories() {
      setLoadingCategories(true);

      const supabase = createClient();

      const { data, error } = await supabase
        .from("material_categories")
        .select("id, name")
        .eq("active", true)
        .order("display_order", { ascending: true });

      if (!active) return;

      if (error) {
        setError("Não foi possível carregar as categorias. Tente novamente.");
        setCategories([]);
      } else {
        setCategories(data ?? []);
      }

      setLoadingCategories(false);
    }

    loadCategories();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadSubcategories() {
      if (!form.category_id) {
        setSubcategories([]);
        return;
      }

      const supabase = createClient();

      const { data, error } = await supabase
        .from("material_subcategories")
        .select("id, name, category_id")
        .eq("category_id", form.category_id)
        .eq("active", true)
        .order("display_order", { ascending: true });

      if (!active) return;

      if (error) {
        setError("Não foi possível carregar as subcategorias.");
        setSubcategories([]);
      } else {
        setSubcategories(data ?? []);
      }
    }

    loadSubcategories();

    return () => {
      active = false;
    };
  }, [form.category_id]);

  useEffect(() => {
    let active = true;

    async function loadCities() {
      if (!form.state) {
        setCities([]);
        setLoadingCities(false);
        return;
      }

      setLoadingCities(true);
      setCities([]);

      try {
        const response = await fetch(
          `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${form.state}/municipios?orderBy=nome`
        );

        if (!response.ok) {
          throw new Error("Não foi possível consultar os municípios.");
        }

        const data: CityOption[] = await response.json();

        if (active) {
          setCities(data);
        }
      } catch {
        if (active) {
          setCities([]);
          setError(
            "Não foi possível carregar as cidades. Verifique sua conexão e tente novamente."
          );
        }
      } finally {
        if (active) {
          setLoadingCities(false);
        }
      }
    }

    loadCities();

    return () => {
      active = false;
    };
  }, [form.state]);

  useEffect(() => {
    return () => {
      images.forEach((image) => {
        URL.revokeObjectURL(image.preview);
      });
    };
  }, [images]);

  function updateField(
    field: keyof typeof form,
    value: string | boolean
  ) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function handleCategoryChange(categoryId: string) {
    const selectedCategory = categories.find(
      (category) => category.id === categoryId
    );

    setForm((previous) => ({
      ...previous,
      category_id: categoryId,
      category: selectedCategory?.name ?? "",
      subcategory: "",
    }));

    setError("");
  }

  function handleStateChange(stateUf: string) {
    setForm((previous) => ({
      ...previous,
      state: stateUf,
      city: "",
    }));

    setCities([]);
    setError("");
  }

  function handleCityChange(cityName: string) {
    updateField("city", cityName);
    setError("");
  }

  function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    setError("");

    const selectedFiles = Array.from(event.target.files ?? []);

    if (images.length + selectedFiles.length > MAX_IMAGES) {
      setError(`Você pode selecionar no máximo ${MAX_IMAGES} fotos.`);
      event.target.value = "";
      return;
    }

    const validImages: SelectedImage[] = [];

    for (const file of selectedFiles) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        setError("Utilize somente imagens JPG, PNG ou WebP.");
        continue;
      }

      if (file.size > MAX_FILE_SIZE) {
        setError("Cada imagem deve ter no máximo 5 MB.");
        continue;
      }

      validImages.push({
        file,
        preview: URL.createObjectURL(file),
      });
    }

    setImages((previous) => [
      ...previous,
      ...validImages,
    ]);

    event.target.value = "";
  }

  function removeImage(index: number) {
    setImages((previous) => {
      const imageToRemove = previous[index];

      if (imageToRemove) {
        URL.revokeObjectURL(imageToRemove.preview);
      }

      return previous.filter((_, imageIndex) => imageIndex !== index);
    });
  }

  async function uploadImages(
    materialId: string,
    uploadedPaths: string[]
  ): Promise<string[]> {
    const supabase = createClient();
    const imageUrls: string[] = [];

    for (let index = 0; index < images.length; index++) {
      const image = images[index];

      const extension =
        image.file.type === "image/jpeg"
          ? "jpg"
          : image.file.type === "image/png"
            ? "png"
            : "webp";

      const fileName = `${crypto.randomUUID()}.${extension}`;
      const filePath = `${companyId}/${materialId}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from("material-images")
        .upload(filePath, image.file, {
          contentType: image.file.type,
          upsert: false,
        });

      if (uploadError) {
        throw new Error(
          `Erro ao enviar a foto ${index + 1}: ${uploadError.message}`
        );
      }

      uploadedPaths.push(filePath);

      const { data } = supabase.storage
        .from("material-images")
        .getPublicUrl(filePath);

      imageUrls.push(data.publicUrl);
    }

    return imageUrls;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");

    const quantity = Number(form.quantity_kg);

    const price =
      form.price.trim() === ""
        ? null
        : Number(form.price.replace(",", "."));

    if (!form.material_name.trim() || !form.category_id) {
      setError("Preencha o nome e selecione uma categoria.");
      return;
    }

    if (
      form.subcategory &&
      !subcategories.some(
        (subcategory) => subcategory.name === form.subcategory
      )
    ) {
      setError("Selecione uma subcategoria válida.");
      return;
    }

    if (!Number.isFinite(quantity) || quantity <= 0) {
      setError("Informe uma quantidade válida, maior que zero.");
      return;
    }

    if (price !== null && (!Number.isFinite(price) || price < 0)) {
      setError("Informe um preço válido.");
      return;
    }

    if (!form.state) {
      setError("Selecione o estado onde o material está localizado.");
      return;
    }

    if (!form.city || !cities.some((city) => city.nome === form.city)) {
      setError("Selecione uma cidade válida na lista.");
      return;
    }

    if (!form.pickup_available && !form.delivery_available) {
      setError("Selecione pelo menos uma opção logística.");
      return;
    }

    setLoading(true);

    let createdMaterialId: string | null = null;
    const uploadedPaths: string[] = [];

    const supabase = createClient();

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Sua sessão expirou. Entre novamente.");
      }

      // Confirma que a empresa da rota pertence ao usuário autenticado.
      const { data: company, error: companyError } = await supabase
        .from("companies")
        .select("id")
        .eq("id", companyId)
        .eq("auth_user_id", user.id)
        .single();

      if (companyError || !company) {
        throw new Error("Você não tem acesso a esta empresa.");
      }

      const { data: material, error: insertError } = await supabase
        .from("materials")
        .insert({
          company_id: companyId,
          material_name: form.material_name.trim(),
          category: form.category,
          subcategory: form.subcategory || null,
          description: form.description.trim() || null,
          quantity_kg: quantity,
          unit: "kg",
          price: form.pricing_type === "free" ? 0 : price,
          pricing_type: form.pricing_type,
          pickup_available: form.pickup_available,
          delivery_available: form.delivery_available,
          city: form.city,
          state: form.state,
          image_urls: [],
          publication_status: "draft",
        })
        .select("id")
        .single();

      if (insertError || !material) {
        throw new Error(
          insertError?.message ?? "Não foi possível cadastrar o material."
        );
      }

      createdMaterialId = material.id;

      if (images.length > 0) {
        const urls = await uploadImages(
          material.id,
          uploadedPaths
        );

        if (urls.length !== images.length) {
          throw new Error("Nem todas as fotos foram enviadas.");
        }

        const { error: imageUpdateError } = await supabase
          .from("materials")
          .update({
            image_urls: urls,
          })
          .eq("id", material.id)
          .eq("company_id", companyId);

        if (imageUpdateError) {
          throw new Error(
            `As fotos foram enviadas, mas não foi possível salvar os endereços: ${imageUpdateError.message}`
          );
        }
      }

      const { error: publishError } = await supabase
        .from("materials")
        .update({
          publication_status: "published",
        })
        .eq("id", material.id)
        .eq("company_id", companyId);

      if (publishError) {
        throw new Error(
          `Material cadastrado, mas não foi possível publicá-lo: ${publishError.message}`
        );
      }

      setSuccess("Material publicado com sucesso!");

      setTimeout(() => {
        router.push(`/empresa/${companyId}/dashboard`);
        router.refresh();
      }, 1200);
    } catch (err) {
      if (uploadedPaths.length > 0) {
        await supabase.storage
          .from("material-images")
          .remove(uploadedPaths);
      }

      if (createdMaterialId) {
        await supabase
          .from("materials")
          .delete()
          .eq("id", createdMaterialId)
          .eq("company_id", companyId);
      }

      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível publicar o material."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <button
        type="button"
        onClick={() => router.push(`/empresa/${companyId}/dashboard`)}
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-[#718078] transition hover:text-[#153D32]"
      >
        <ArrowLeft size={17} />
        Voltar ao painel
      </button>

      <div className="mb-7">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#E9F3ED] text-[#27845B]">
          <Package size={24} />
        </div>

        <p className="mb-2 text-sm font-semibold text-[#27845B]">
          MEUS MATERIAIS
        </p>

        <h1 className="text-2xl font-bold text-[#153D32] md:text-3xl">
          Cadastrar material
        </h1>

        <p className="mt-2 text-sm text-[#718078]">
          Informe os dados do material que sua empresa deseja disponibilizar.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="rounded-2xl border border-[#E5EBE6] bg-white p-5 shadow-sm md:p-7">
          <h2 className="mb-1 font-semibold text-[#153D32]">
            Informações do material
          </h2>

          <p className="mb-6 text-xs text-[#9AA69E]">
            Identifique o material e suas características.
          </p>

          <div className="grid gap-5 md:grid-cols-2">
            <label className={labelClass}>
              Nome do material *
              <input
                className={inputClass}
                placeholder="Ex.: Papelão ondulado"
                value={form.material_name}
                onChange={(e) => updateField("material_name", e.target.value)}
                required
              />
            </label>

            <label className={labelClass}>
              Categoria *
              <select
                className={inputClass}
                value={form.category_id}
                onChange={(e) => handleCategoryChange(e.target.value)}
                required
                disabled={loadingCategories}
              >
                <option value="">
                  {loadingCategories
                    ? "Carregando categorias..."
                    : "Selecione uma categoria"}
                </option>

                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>

            <label className={labelClass}>
              Subcategoria
              <select
                className={inputClass}
                value={form.subcategory}
                onChange={(e) => updateField("subcategory", e.target.value)}
                disabled={!form.category_id || subcategories.length === 0}
              >
                <option value="">
                  {!form.category_id
                    ? "Selecione primeiro uma categoria"
                    : subcategories.length === 0
                      ? "Nenhuma subcategoria disponível"
                      : "Selecione uma subcategoria"}
                </option>

                {subcategories.map((subcategory) => (
                  <option key={subcategory.id} value={subcategory.name}>
                    {subcategory.name}
                  </option>
                ))}
              </select>
            </label>

            <label className={labelClass}>
              Quantidade disponível (kg) *
              <input
                className={inputClass}
                type="number"
                min="0.1"
                step="0.1"
                placeholder="Ex.: 500"
                value={form.quantity_kg}
                onChange={(e) => updateField("quantity_kg", e.target.value)}
                required
              />
            </label>

            <label className={`${labelClass} md:col-span-2`}>
              Descrição
              <textarea
                className={inputClass}
                rows={4}
                placeholder="Descreva as condições, características e outras informações relevantes."
                value={form.description}
                onChange={(e) => updateField("description", e.target.value)}
              />
            </label>
          </div>
        </section>

        <section className="rounded-2xl border border-[#E5EBE6] bg-white p-5 shadow-sm md:p-7">
          <h2 className="mb-1 font-semibold text-[#153D32]">
            Fotos do material
          </h2>

          <p className="mb-5 text-xs text-[#9AA69E]">
            Adicione até 5 fotos para que outras empresas possam visualizar o material.
          </p>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            {images.map((image, index) => (
              <div
                key={image.preview}
                className="group relative aspect-square overflow-hidden rounded-xl border border-[#DDE6DF] bg-[#F6F8F6]"
              >
                <img
                  src={image.preview}
                  alt={`Foto ${index + 1} do material`}
                  className="h-full w-full object-cover"
                />

                {index === 0 && (
                  <span className="absolute bottom-2 left-2 rounded-md bg-[#153D32]/90 px-2 py-1 text-[10px] font-semibold text-white">
                    Principal
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => removeImage(index)}
                  aria-label={`Remover foto ${index + 1}`}
                  className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-red-600 shadow-sm transition hover:bg-red-50"
                >
                  <X size={16} />
                </button>
              </div>
            ))}

            {images.length < MAX_IMAGES && (
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#C9D8CD] bg-[#FAFCFA] text-[#718078] transition hover:border-[#27845B] hover:bg-[#F0F7F1]">
                <ImagePlus size={27} className="mb-2 text-[#27845B]" />
                <span className="text-xs font-semibold">
                  Adicionar foto
                </span>
                <span className="mt-1 text-[10px]">
                  {images.length}/{MAX_IMAGES}
                </span>

                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleImageChange}
                  className="hidden"
                  disabled={loading}
                />
              </label>
            )}
          </div>

          <p className="mt-4 text-xs text-[#9AA69E]">
            JPG, PNG ou WebP. Máximo de 5 MB por foto.
          </p>

          {images.length > 0 && (
            <button
              type="button"
              onClick={() => {
                images.forEach((image) =>
                  URL.revokeObjectURL(image.preview)
                );
                setImages([]);
              }}
              className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-red-600 hover:text-red-700"
            >
              <Trash2 size={14} />
              Remover todas as fotos
            </button>
          )}
        </section>

        <section className="rounded-2xl border border-[#E5EBE6] bg-white p-5 shadow-sm md:p-7">
          <h2 className="mb-1 font-semibold text-[#153D32]">
            Condições de negociação
          </h2>

          <p className="mb-6 text-xs text-[#9AA69E]">
            Defina como o material será disponibilizado.
          </p>

          <label className={labelClass}>
            Tipo de negociação
            <select
              className={inputClass}
              value={form.pricing_type}
              onChange={(e) => updateField("pricing_type", e.target.value)}
            >
              <option value="fixed">Preço definido</option>
              <option value="negotiable">Preço negociável</option>
              <option value="free">Doação gratuita</option>
            </select>
          </label>

          {form.pricing_type !== "free" && (
            <label className={`${labelClass} mt-5 block`}>
              Preço (R$)
              <input
                className={inputClass}
                type="number"
                min="0"
                step="0.01"
                placeholder="Ex.: 250,00"
                value={form.price}
                onChange={(e) => updateField("price", e.target.value)}
              />
            </label>
          )}
        </section>

        <section className="rounded-2xl border border-[#E5EBE6] bg-white p-5 shadow-sm md:p-7">
          <h2 className="mb-1 font-semibold text-[#153D32]">
            Logística e localização
          </h2>

          <p className="mb-6 text-xs text-[#9AA69E]">
            Selecione o estado e depois a cidade onde o material está disponível.
          </p>

          <div className="grid gap-5 md:grid-cols-2">
            <label className={labelClass}>
              Estado *
              <select
                className={inputClass}
                value={form.state}
                onChange={(e) => handleStateChange(e.target.value)}
                required
              >
                <option value="">Selecione um estado</option>

                {BRAZILIAN_STATES.map((state) => (
                  <option key={state.uf} value={state.uf}>
                    {state.name} ({state.uf})
                  </option>
                ))}
              </select>
            </label>

            <label className={labelClass}>
              Cidade *
              <select
                className={inputClass}
                value={form.city}
                onChange={(e) => handleCityChange(e.target.value)}
                required
                disabled={!form.state || loadingCities || cities.length === 0}
              >
                <option value="">
                  {!form.state
                    ? "Selecione primeiro um estado"
                    : loadingCities
                      ? "Carregando cidades..."
                      : cities.length === 0
                        ? "Cidades indisponíveis"
                        : "Selecione uma cidade"}
                </option>

                {cities.map((city) => (
                  <option key={city.id} value={city.nome}>
                    {city.nome}
                  </option>
                ))}
              </select>

              {loadingCities && (
                <span className="mt-2 flex items-center gap-2 text-xs font-normal text-[#718078]">
                  <Loader2 size={13} className="animate-spin" />
                  Consultando municípios do IBGE...
                </span>
              )}
            </label>
          </div>

          <div className="mt-6 space-y-4">
            <label className="flex cursor-pointer items-center gap-3 text-sm text-[#385348]">
              <input
                type="checkbox"
                checked={form.pickup_available}
                onChange={(e) =>
                  updateField("pickup_available", e.target.checked)
                }
                className="h-4 w-4 accent-[#27845B]"
              />
              Retirada disponível no local
            </label>

            <label className="flex cursor-pointer items-center gap-3 text-sm text-[#385348]">
              <input
                type="checkbox"
                checked={form.delivery_available}
                onChange={(e) =>
                  updateField("delivery_available", e.target.checked)
                }
                className="h-4 w-4 accent-[#27845B]"
              />
              Empresa oferece entrega
            </label>
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            <CheckCircle2 size={18} />
            {success}
          </div>
        )}

        <div className="flex justify-end pb-8">
          <button
            type="submit"
            disabled={
              loading ||
              loadingCategories ||
              loadingCities ||
              categories.length === 0
            }
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#153D32] px-7 text-sm font-semibold text-white shadow-sm transition hover:bg-[#205442] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading && (
              <Loader2 size={17} className="animate-spin" />
            )}

            {loading ? "Publicando..." : "Publicar material"}
          </button>
        </div>
      </form>
    </div>
  );
}
