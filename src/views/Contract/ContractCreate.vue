<template>
  <div class="create-page" dir="rtl">
    <div class="create-shell">
      <!-- ═══════ هدر ═══════ -->
      <header class="page-header">
        <div class="header-main">
          <span class="header-icon" aria-hidden="true"><i class="pi pi-file-plus" /></span>
          <div>
            <h1>ثبت قرارداد جدید</h1>
            <p>اطلاعات قرارداد را در چهار مرحله وارد و نهایی کنید.</p>
          </div>
        </div>
        <div class="header-actions">
          <Button v-if="showForm" type="button" label="تغییر روش ورود" icon="pi pi-sync" severity="secondary" text @click="changeEntryMode" />
          <Button type="button" label="انصراف" icon="pi pi-times" severity="secondary" outlined @click="router.push('/contracts')" />
        </div>
      </header>

      <!-- ═══════ انتخاب روش ورود اطلاعات ═══════ -->
      <section v-if="!showForm" class="panel entry-panel">
        <div class="panel-head">
          <span class="panel-icon"><i class="pi pi-sign-in" /></span>
          <div>
            <h2>روش ورود اطلاعات را انتخاب کنید</h2>
            <p>اطلاعات را از اتوماسیون اداری دریافت کنید یا خودتان وارد کنید.</p>
          </div>
        </div>

        <div v-if="entryMode !== 'automation'" class="panel-body entry-options">
          <button type="button" class="entry-card" @click="entryMode = 'automation'">
            <span class="entry-card-icon"><i class="pi pi-cloud-download" /></span>
            <strong>واکشی از اتوماسیون اداری</strong>
            <small>با شماره نامه، مشخصات قرارداد، پیمانکار و آیتم‌ها به‌صورت خودکار پر می‌شود.</small>
          </button>
          <button type="button" class="entry-card" @click="entryMode = 'manual'">
            <span class="entry-card-icon alt"><i class="pi pi-pencil" /></span>
            <strong>ورود دستی اطلاعات</strong>
            <small>همه فیلدها را خودتان مرحله‌به‌مرحله تکمیل می‌کنید.</small>
          </button>
        </div>

        <div v-else class="panel-body import-box">
          <label class="field import-field">
            <span class="field-label">شماره نامه اتوماسیون</span>
            <InputText v-model="entityNumber" class="field-control" placeholder="شماره نامه را وارد کنید" @keyup.enter="importAutomationRecord" />
          </label>
          <div class="import-actions">
            <Button type="button" label="دریافت اطلاعات" icon="pi pi-search" :loading="importLoading" :disabled="!entityNumber.trim()" @click="importAutomationRecord" />
            <Button type="button" label="بازگشت" severity="secondary" text @click="entryMode = null" />
          </div>
          <p v-if="importError" class="field-error import-error" role="alert"><i class="pi pi-exclamation-circle" />{{ importError }}</p>
        </div>
      </section>

      <div v-if="automationRecord" class="notice notice-success">
        <i class="pi pi-check-circle" />
        <span>اطلاعات نامه <strong>{{ automationRecord.entity_number }}</strong> از اتوماسیون دریافت شد. می‌توانید آن را بررسی و ویرایش کنید.</span>
      </div>

      <!-- ═══════ مراحل ═══════ -->
      <nav v-if="showForm" class="stepper" aria-label="مراحل ثبت قرارداد">
        <ol class="stepper-list">
          <li v-for="(s, idx) in steps" :key="s.label" class="stepper-li">
            <button
                type="button"
                class="step"
                :class="{ active: currentStep === idx, done: currentStep > idx }"
                :disabled="idx > currentStep"
                :aria-current="currentStep === idx ? 'step' : undefined"
                @click="goToStep(idx)"
            >
              <span class="step-dot">
                <i v-if="currentStep > idx" class="pi pi-check" />
                <span v-else>{{ idx + 1 }}</span>
              </span>
              <span class="step-text">
                <small>مرحله {{ idx + 1 }}</small>
                <b>{{ s.label }}</b>
              </span>
            </button>
          </li>
        </ol>
        <div class="stepper-track" aria-hidden="true"><div class="stepper-progress" :style="{ width: progressWidth }" /></div>
      </nav>

      <!-- ═══════ فرم ═══════ -->
      <form v-if="showForm" class="create-form" novalidate @submit.prevent="handleSubmit">
        <Message v-if="errorSummary.length" severity="error" :closable="false">
          برای ادامه، {{ errorSummary.length }} مورد را اصلاح کنید: {{ errorSummary.join('، ') }}
        </Message>

        <!-- مرحله ۱: اطلاعات پایه -->
        <div v-if="currentStep === 0" class="form-step">
          <section class="panel">
            <div class="panel-head">
              <span class="panel-icon"><i class="pi pi-info-circle" /></span>
              <div>
                <h2>اطلاعات پایه قرارداد</h2>
                <p>مشخصات کلی، طرفین و مدت قرارداد را وارد کنید.</p>
              </div>
            </div>

            <div class="panel-body">
              <div class="grid">
                <div class="field col-4">
                  <label class="field-label">نوع قرارداد <span class="required">*</span></label>
                  <Select v-model="form.type" :options="typeOptions" option-label="label" option-value="value" class="field-control" />
                </div>

                <div class="field col-8">
                  <label class="field-label" for="f-subject">موضوع قرارداد <span class="required">*</span></label>
                  <InputText id="f-subject" v-model="form.subject" class="field-control" :invalid="!!errors.subject" placeholder="مثال: قرارداد ساخت ساختمان اداری" />
                  <p v-if="errors.subject" class="field-error"><i class="pi pi-exclamation-circle" />{{ errors.subject }}</p>
                </div>

                <div class="field col-4">
                  <label class="field-label" for="f-number">شماره قرارداد <span class="required">*</span></label>
                  <InputText
                      id="f-number"
                      v-model="form.contract_number"
                      class="field-control"
                      dir="ltr"
                      :invalid="!!errors.contract_number"
                      :placeholder="form.type === 'upstream' ? 'شماره قرارداد کارفرمایی' : '1405/100'"
                      @blur="form.contract_number = form.contract_number.trim()"
                  />
                  <p v-if="errors.contract_number" class="field-error"><i class="pi pi-exclamation-circle" />{{ errors.contract_number }}</p>
                </div>

                <div class="field col-4">
                  <label class="field-label">دستگاه نظارت <span class="required">*</span></label>
                  <Select v-model="form.unit_id" :options="organizationalUnits" option-label="name" option-value="id" class="field-control" placeholder="دستگاه نظارت را انتخاب کنید" :invalid="!!errors.unit_id" filter />
                  <p v-if="errors.unit_id" class="field-error"><i class="pi pi-exclamation-circle" />{{ errors.unit_id }}</p>
                </div>

                <div class="field col-4">
                  <label class="field-label">دسته قرارداد <span class="required">*</span></label>
                  <Select v-model="form.contract_category" :options="categoryOptions" option-label="label" option-value="value" class="field-control" />
                </div>

                <div class="field" :class="form.type === 'downstream' ? 'col-6' : 'col-12'">
                  <label class="field-label">طرف قرارداد <span class="required">*</span></label>
                  <Select
                      v-model="form.party_id"
                      :options="partySuggestions"
                      option-value="id"
                      option-label="name"
                      :filter-fields="partyFilterFields"
                      placeholder="جستجوی نام یا شناسه ملی..."
                      class="field-control"
                      :invalid="!!errors.party_id"
                      filter
                      filter-placeholder="نام یا شناسه ملی را وارد کنید"
                      show-clear
                      :loading="partyStore.loadingContractors ?? false"
                      :disabled="!!automationRecord"
                  />
                  <p v-if="errors.party_id" class="field-error"><i class="pi pi-exclamation-circle" />{{ errors.party_id }}</p>
                </div>

                <div v-if="form.type === 'downstream'" class="field col-6">
                  <label class="field-label">قرارداد کارفرمایی / پروژه <span class="required">*</span></label>
                  <Select v-model="form.parent_contract_id" :options="employerContracts" option-label="label" option-value="id" class="field-control" filter show-clear placeholder="قرارداد کارفرمایی متناظر را انتخاب کنید" :invalid="!!errors.parent_contract_id" />
                  <small v-if="automationRecord?.project" class="field-hint">پروژه در اتوماسیون: {{ automationRecord.project }}</small>
                  <p v-if="errors.parent_contract_id" class="field-error"><i class="pi pi-exclamation-circle" />{{ errors.parent_contract_id }}</p>
                </div>

                <div class="field col-6">
                  <PersianDatePicker v-model="form.start_date" label="تاریخ شروع" :required="true" :invalid="!!errors.start_date" icon="pi pi-calendar-plus" />
                  <p v-if="errors.start_date" class="field-error"><i class="pi pi-exclamation-circle" />{{ errors.start_date }}</p>
                </div>
                <div class="field col-6">
                  <PersianDatePicker v-model="form.end_date" label="تاریخ پایان" :required="true" :invalid="!!errors.end_date" icon="pi pi-calendar-times" />
                  <p v-if="errors.end_date" class="field-error"><i class="pi pi-exclamation-circle" />{{ errors.end_date }}</p>
                </div>

                <div class="field col-12">
                  <label class="field-label" for="f-desc">توضیحات</label>
                  <Textarea id="f-desc" v-model="form.description" rows="4" class="field-control" auto-resize placeholder="توضیحات تکمیلی درباره قرارداد (اختیاری)" />
                </div>
              </div>

              <!-- اطلاعات پیمانکار (فقط در واکشی از اتوماسیون) -->
              <div v-if="automationRecord" class="subsection">
                <h3><i class="pi pi-id-card" /> اطلاعات پیمانکار و حساب بانکی</h3>
                <div class="grid">
                  <label class="field col-4"><span class="field-label">نام پیمانکار</span><InputText v-model="automationRecord.contractor.name" class="field-control" /></label>
                  <label class="field col-4"><span class="field-label">شناسه ملی</span><InputText v-model="automationRecord.contractor.national_id" class="field-control" dir="ltr" /></label>
                  <label class="field col-4"><span class="field-label">موبایل پیمانکار</span><InputText v-model="automationRecord.contractor.phone" class="field-control" dir="ltr" inputmode="tel" /></label>
                  <label class="field col-4"><span class="field-label">شماره حساب</span><InputText v-model="automationRecord.contractor.account_number" class="field-control" dir="ltr" /></label>
                  <label class="field col-4"><span class="field-label">نام صاحب حساب</span><InputText v-model="automationRecord.contractor.account_holder_name" class="field-control" /></label>
                  <label class="field col-4">
                    <span class="field-label">نام بانک</span>
                    <InputText v-model="automationRecord.contractor.bank_name" class="field-control" />
                    <small class="field-hint">نام بانک در اتوماسیون موجود نیست؛ دستی وارد کنید.</small>
                  </label>
                </div>
              </div>
            </div>
          </section>
        </div>

        <!-- مرحله ۲: آیتم‌های قرارداد -->
        <div v-if="currentStep === 1" class="form-step">
          <section class="panel">
            <div class="panel-head">
              <span class="panel-icon"><i class="pi pi-list" /></span>
              <div>
                <h2>آیتم‌های قرارداد</h2>
                <p>{{ form.type === 'upstream' ? 'بهای واحد، تعداد دستگاه و مدت ماهانه قرارداد را ثبت کنید.' : 'اقلام و تعداد دستگاه‌های قرارداد را ثبت کنید.' }}</p>
              </div>
            </div>
            <div class="panel-body stack">
              <Message v-if="form.type === 'upstream'" severity="info" :closable="false">
                مبلغ هر ردیف از بهای واحد، تعداد دستگاه و تعداد ماه محاسبه می‌شود.
              </Message>
              <Message v-if="deviceCountOverageWarnings.length" severity="warn" :closable="false">
                <div class="warn-list">
                  <strong>هشدار: تعداد دستگاه با قرارداد کارفرمایی هم‌خوانی ندارد.</strong>
                  <p v-for="warning in deviceCountOverageWarnings" :key="warning">{{ warning }} در صورت ثبت، افزایش تعداد باید در الحاقیه درج شود.</p>
                </div>
              </Message>
              <ContractItemsTable v-model="form.items" :readonly="false" :require-device-count="true" :employer-mode="form.type === 'upstream'" :duration-months="durationMonths" :amount-multiplier="Number(automationRecord?.period_months) || 1" />
              <p v-if="errors.items" class="field-error items-error"><i class="pi pi-exclamation-circle" />{{ errors.items }}</p>
            </div>
          </section>
        </div>

        <!-- مرحله ۳: متن قرارداد -->
        <div v-if="currentStep === 2" class="form-step">
          <section class="panel panel-wide">
            <div class="panel-head">
              <span class="panel-icon"><i class="pi pi-file-edit" /></span>
              <div>
                <h2>{{ form.type === 'upstream' ? 'فایل قرارداد نهایی امضاشده' : 'متن کامل قرارداد' }}</h2>
                <p v-if="form.type === 'upstream'">فایل اسکن‌شده قرارداد نهایی که امضا دارد را بارگذاری کنید.</p>
                <p v-else>این متن هنگام امضا به پیمانکار نمایش داده می‌شود. می‌توانید از مینوت استفاده کنید یا متن را از Word کپی کنید.</p>
              </div>
            </div>

            <div class="panel-body stack">
              <div v-if="form.type === 'upstream'" class="signed-contract-upload">
                <label class="field-label" for="signed-contract-file">فایل اسکن‌شده قرارداد امضاشده <span class="required">*</span></label>
                <input id="signed-contract-file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" class="field-control" @change="selectContractFile" />
                <small class="field-hint">فرمت PDF یا تصویر JPG/PNG، حداکثر ۲۰ مگابایت.</small>
                <p v-if="errors.contract_file" class="field-error"><i class="pi pi-exclamation-circle" />{{ errors.contract_file }}</p>
                <div v-if="contractFilePreview" class="contract-file-preview">
                  <iframe v-if="contractFileIsPdf" :src="contractFilePreview" title="پیش‌نمایش فایل قرارداد" />
                  <img v-else :src="contractFilePreview" alt="پیش‌نمایش قرارداد اسکن‌شده" />
                </div>
                <span v-if="contractFile" class="field-hint">{{ contractFile.name }}</span>
              </div>

              <!-- نوار ابزار: مینوت و جدول -->
              <template v-else>
              <div class="editor-tools">
                <div class="tool-group">
                  <span class="tool-title"><i class="pi pi-book" /> مینوت</span>
                  <Select v-model="selectedMinuteId" :options="minutes" option-label="title" option-value="id" placeholder="انتخاب مینوت" class="minute-select" filter :disabled="!minutes.length" />
                  <Button type="button" label="افزودن به متن" icon="pi pi-plus" size="small" :disabled="!selectedMinuteId" @click="insertMinute" />
                  <small v-if="!minutes.length" class="field-hint">برای این دسته قرارداد مینوتی ثبت نشده است.</small>
                </div>
                <div class="tool-group">
                  <span class="tool-title"><i class="pi pi-table" /> جدول</span>
                  <Button type="button" label="درج جدول" icon="pi pi-plus" size="small" severity="secondary" outlined @click="runTableAction('insert')" />
                  <Button type="button" label="سطر" icon="pi pi-arrow-down" size="small" severity="secondary" text :disabled="!inTable" @click="runTableAction('rowBelow')" />
                  <Button type="button" label="ستون" icon="pi pi-arrow-left" size="small" severity="secondary" text :disabled="!inTable" @click="runTableAction('colAfter')" />
                  <Button type="button" label="حذف سطر" icon="pi pi-minus" size="small" severity="secondary" text :disabled="!inTable" @click="runTableAction('delRow')" />
                  <Button type="button" label="حذف ستون" icon="pi pi-minus" size="small" severity="secondary" text :disabled="!inTable" @click="runTableAction('delCol')" />
                  <Button type="button" label="حذف جدول" icon="pi pi-trash" size="small" severity="danger" text :disabled="!inTable" @click="runTableAction('delTable')" />
                </div>
              </div>

              <Editor
                  v-model="form.content"
                  class="contract-editor"
                  editor-style="height: max(560px, calc(100dvh - 460px))"
                  :formats="editorFormats"
                  :modules="editorModules"
                  @load="onEditorLoad"
                  @text-change="updateInTable"
                  @selection-change="updateInTable"
              >
                <template #toolbar>
                  <span class="ql-formats">
                    <select class="ql-header" aria-label="اندازه عنوان">
                      <option value="1">عنوان ۱</option>
                      <option value="2">عنوان ۲</option>
                      <option value="3">عنوان ۳</option>
                      <option value="4">عنوان ۴</option>
                      <option value="5">عنوان ۵</option>
                      <option value="6">عنوان ۶</option>
                      <option selected>متن عادی</option>
                    </select>
                  </span>
                  <span class="ql-formats">
                    <button type="button" class="ql-bold" aria-label="ضخیم" />
                    <button type="button" class="ql-italic" aria-label="ایتالیک" />
                    <button type="button" class="ql-underline" aria-label="زیرخط" />
                    <button type="button" class="ql-strike" aria-label="خط‌خورده" />
                  </span>
                  <span class="ql-formats">
                    <button type="button" class="ql-script" value="sub" aria-label="زیرنویس" />
                    <button type="button" class="ql-script" value="super" aria-label="بالانویس" />
                  </span>
                  <span class="ql-formats">
                    <button type="button" class="ql-list" value="ordered" aria-label="فهرست شماره‌دار" />
                    <button type="button" class="ql-list" value="bullet" aria-label="فهرست نشانه‌دار" />
                    <button type="button" class="ql-indent" value="-1" aria-label="کاهش تورفتگی" />
                    <button type="button" class="ql-indent" value="+1" aria-label="افزایش تورفتگی" />
                  </span>
                  <span class="ql-formats">
                    <select class="ql-color" aria-label="رنگ متن" />
                    <select class="ql-background" aria-label="رنگ پس‌زمینه" />
                  </span>
                  <span class="ql-formats">
                    <select class="ql-align" aria-label="تراز متن" />
                    <button type="button" class="ql-direction" value="rtl" aria-label="راست‌به‌چپ" />
                  </span>
                  <span class="ql-formats">
                    <button type="button" class="ql-blockquote" aria-label="نقل‌قول" />
                    <button type="button" class="ql-code-block" aria-label="بلوک کد" />
                  </span>
                  <span class="ql-formats">
                    <button type="button" class="ql-link" aria-label="افزودن پیوند" />
                    <button type="button" class="ql-image" aria-label="افزودن تصویر" />
                  </span>
                  <span class="ql-formats">
                    <button type="button" class="ql-clean" aria-label="پاک‌کردن قالب‌بندی" />
                  </span>
                </template>
              </Editor>

              <div class="editor-meta">
                <template v-if="form.content">
                  <span><i class="pi pi-file" /> حدود {{ pageEstimate }} صفحه</span>
                  <span><i class="pi pi-align-right" /> {{ plainTextLength }} کاراکتر</span>
                </template>
                <Message v-else severity="warn" :closable="false" class="meta-warn">
                  ثبت متن قرارداد اختیاری است، اما برای شفافیت بیشتر توصیه می‌شود.
                </Message>
              </div>
              </template>
            </div>
          </section>
        </div>

        <!-- مرحله ۴: تایید نهایی -->
        <div v-if="currentStep === 3" class="form-step">
          <section class="panel">
            <div class="panel-head">
              <span class="panel-icon gold"><i class="pi pi-check-circle" /></span>
              <div>
                <h2>تایید نهایی قرارداد</h2>
                <p>اطلاعات را بررسی کنید و در صورت صحت، قرارداد را ثبت کنید.</p>
              </div>
            </div>

            <div class="panel-body stack">
              <Message v-if="deviceCountOverageWarnings.length" severity="warn" :closable="false">
                <div class="warn-list">
                  <strong>هشدار: تعداد دستگاه‌ها از مانده قرارداد کارفرمایی بیشتر است.</strong>
                  <p v-for="warning in deviceCountOverageWarnings" :key="warning">{{ warning }} ثبت قرارداد ادامه می‌یابد؛ افزایش تعداد باید با الحاقیه قرارداد کارفرمایی پوشش داده شود.</p>
                </div>
              </Message>

              <dl class="summary-grid">
                <div class="summary-item wide">
                  <dt>موضوع قرارداد</dt>
                  <dd>{{ form.subject }}</dd>
                </div>
                <div class="summary-item">
                  <dt>شماره قرارداد</dt>
                  <dd dir="ltr" class="ltr-right">{{ form.contract_number }}</dd>
                </div>
                <div class="summary-item">
                  <dt>دستگاه نظارت</dt>
                  <dd>{{ selectedUnit?.name || '—' }}</dd>
                </div>
                <div class="summary-item">
                  <dt>نوع قرارداد</dt>
                  <dd>{{ typeOptions.find(t => t.value === form.type)?.label }}</dd>
                </div>
                <div class="summary-item">
                  <dt>دسته قرارداد</dt>
                  <dd>{{ categoryOptions.find(c => c.value === form.contract_category)?.label }}</dd>
                </div>
                <div class="summary-item">
                  <dt>طرف قرارداد</dt>
                  <dd>{{ selectedParty?.name || automationRecord?.contractor?.name || '—' }}</dd>
                </div>
                <div class="summary-item">
                  <dt>مدت قرارداد</dt>
                  <dd><DateDisplay :date="form.start_date" /> تا <DateDisplay :date="form.end_date" /></dd>
                </div>
                <div class="summary-item">
                  <dt>تعداد آیتم‌ها</dt>
                  <dd>{{ form.items.length }} آیتم</dd>
                </div>
                <div class="summary-item highlight">
                  <dt>مبلغ کل</dt>
                  <dd><AmountDisplay :amount="totalAmount" unit="smart" /></dd>
                </div>
              </dl>

              <ContractItemsTable
                  v-if="form.items.length"
                  :model-value="form.items"
                  :readonly="true"
                  :employer-items="employerItems"
                  :amount-multiplier="Number(automationRecord?.period_months) || 1"
                  :employer-mode="form.type === 'upstream'"
                  :duration-months="durationMonths"
                  title="جزئیات آیتم‌های قرارداد"
              />

              <div class="notice notice-info">
                <i class="pi pi-info-circle" />
                <span>پس از ثبت، قرارداد در وضعیت <strong>«پیش‌نویس»</strong> قرار می‌گیرد و می‌توانید آن را ویرایش یا برای تایید ارسال کنید.</span>
              </div>
            </div>
          </section>
        </div>

        <!-- ═══════ نوار ناوبری ═══════ -->
        <div class="form-footer">
          <div class="footer-side">
            <Button v-if="currentStep > 0" type="button" label="مرحله قبل" icon="pi pi-arrow-right" severity="secondary" outlined @click="prevStep" />
          </div>
          <span class="footer-progress">مرحله {{ currentStep + 1 }} از {{ steps.length }}</span>
          <div class="footer-side footer-end">
            <Button v-if="currentStep < steps.length - 1" type="button" label="مرحله بعد" icon="pi pi-arrow-left" icon-pos="left" @click="nextStep" />
            <Button v-else type="submit" label="ثبت قرارداد" icon="pi pi-check" severity="success" :loading="loading" />
          </div>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup>
import { ref, shallowRef, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import Select from 'primevue/select'
import Button from 'primevue/button'
import Editor from 'primevue/editor'
import Message from 'primevue/message'
import { useContractStore } from '@/stores/contractStore'
import { usePartyStore } from '@/stores/partyStore'
import { useContract } from '@/composables/useContract'
import { useDateFormatter } from '@/composables/useDateFormatter'
import PersianDatePicker from '@/components/contract/PersianDatePicker.vue'
import ContractItemsTable from '@/components/contract/ContractItemsTable.vue'
import DateDisplay from '@/components/contract/DateDisplay.vue'
import AmountDisplay from '@/components/contract/AmountDisplay.vue'
import { showToast } from '@/plugins/toast'
import api from '@/api/axios'

const router = useRouter()
const contractStore = useContractStore()
const partyStore = usePartyStore()
const { typeOptions } = useContract()
const { toJalali } = useDateFormatter()

/* ───────── وضعیت صفحه ───────── */
const currentStep = ref(0)
const entryMode = ref(null)
const entityNumber = ref('')
const importLoading = ref(false)
const importError = ref('')
const automationRecord = ref(null)
const employerContracts = ref([])
const employerItems = ref([])
const loading = ref(false)
const errors = ref({})
const contractFile = ref(null)
const contractFilePreview = ref('')
const contractFileIsPdf = computed(() => contractFile.value?.type === 'application/pdf')
const minutes = ref([])
const organizationalUnits = ref([])
const selectedMinuteId = ref(null)

const showForm = computed(() => entryMode.value === 'manual' || !!automationRecord.value)
const errorSummary = computed(() => Object.values(errors.value))

const latinDigits = (value) => String(value ?? '')
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660))

const categoryOptions = [
  { label: 'ساعتی', value: 'hourly' },
  { label: 'تناژی', value: 'tonnage' },
  { label: 'تناژی-ساعتی', value: 'tonnage_hourly' },
  { label: '-', value: '-' },
]

const steps = [
  { label: 'اطلاعات پایه', icon: 'pi pi-info-circle' },
  { label: 'آیتم‌های قرارداد', icon: 'pi pi-list' },
  { label: 'متن قرارداد', icon: 'pi pi-file-edit' },
  { label: 'تایید نهایی', icon: 'pi pi-check-circle' },
]

const form = ref({
  subject: '',
  contract_number: '',
  unit_id: null,
  party_id: null,
  parent_contract_id: null,
  type: 'downstream',
  contract_category: 'hourly',
  start_date: null,
  end_date: null,
  amount: null,
  currency: 'IRR',
  description: '',
  content: '',
  items: [],
})

const durationMonths = computed(() => {
  if (!form.value.start_date || !form.value.end_date) return 1
  const start = new Date(form.value.start_date)
  const end = new Date(form.value.end_date)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 1
  return Math.max(1, (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth())
})

watch([() => form.value.start_date, () => form.value.end_date], () => {
  if (form.value.type !== 'upstream') return
  form.value.items = form.value.items.map((item, index) => ({
    ...item,
    item_code: String(index + 1),
    duration_months: durationMonths.value,
    total_price: (Number(item.quantity) || 0) * (Number(item.unit_price) || 0) * (Number(item.device_count) || 0) * durationMonths.value,
  }))
})

const selectContractFile = (event) => {
  const file = event.target.files?.[0] || null
  contractFile.value = file
  errors.value.contract_file = ''
  if (contractFilePreview.value) URL.revokeObjectURL(contractFilePreview.value)
  contractFilePreview.value = file ? URL.createObjectURL(file) : ''
  if (file && file.size > 20 * 1024 * 1024) errors.value.contract_file = 'حجم فایل قرارداد نباید بیشتر از ۲۰ مگابایت باشد.'
  else if (file && !['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) errors.value.contract_file = 'فایل قرارداد باید PDF یا تصویر JPG/PNG باشد.'
}

/* ───────── ویرایشگر متن (Quill) با پشتیبانی جدول ───────── */
const editorQuill = shallowRef(null)
const inTable = ref(false)
const editorModules = { table: true }
const editorFormats = [
  'header', 'bold', 'italic', 'underline', 'strike',
  'script', 'list', 'bullet', 'indent', 'direction',
  'color', 'background', 'align', 'blockquote',
  'code-block', 'link', 'image', 'table',
]

const onEditorLoad = ({ instance }) => { editorQuill.value = instance }

const updateInTable = () => {
  try {
    const tableModule = editorQuill.value?.getModule('table')
    inTable.value = Boolean(tableModule && tableModule.getTable()[0])
  } catch {
    inTable.value = false
  }
}

const tableActions = {
  insert: t => t.insertTable(3, 3),
  rowBelow: t => t.insertRowBelow(),
  colAfter: t => t.insertColumnRight(),
  delRow: t => t.deleteRow(),
  delCol: t => t.deleteColumn(),
  delTable: t => t.deleteTable(),
}

const runTableAction = (name) => {
  const quill = editorQuill.value
  const tableModule = quill?.getModule('table')
  if (!tableModule) {
    showToast({ severity: 'warn', summary: 'ابزار جدول در دسترس نیست', detail: 'ویرایشگر هنوز بارگذاری نشده است.', life: 4000 })
    return
  }
  quill.focus()
  if (!quill.getSelection()) quill.setSelection(Math.max(quill.getLength() - 1, 0), 0)
  tableActions[name](tableModule)
  updateInTable()
}

// اگر مینوت HTML بلوکی (مثل جدول) داشته باشد، نباید داخل <p> گذاشته شود
const BLOCK_HTML = /<(table|ul|ol|h[1-6]|div|p|blockquote)[\s>]/i

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]))

const minuteVariables = computed(() => {
  const partyName = selectedParty.value?.name || automationRecord.value?.contractor?.name || ''
  const contractor = automationRecord.value?.contractor || selectedParty.value || {}
  const monthlyHours = (automationRecord.value?.items || []).reduce((total, item) =>
    total + (Number(item.quantity) || 0) * (Number(item.device_count) || 0), 0
  ) || Number(automationRecord.value?.monthly_hours) || 0
  const dailyWorkHours = (automationRecord.value?.items || []).reduce((total, item) =>
    total + (Number(item.daily_hours) || 0) * (Number(item.device_count) || 0), 0
  )
  const deviceCount = Number(automationRecord.value?.number_of_devices)
    || (automationRecord.value?.items || []).reduce((total, item) => total + (Number(item.device_count) || 0), 0)
  const employerContract = employerContracts.value.find(contract => String(contract.id) === String(form.value.parent_contract_id))
  const employerContractNumber = employerContract?.contract_number || automationRecord.value?.parent_contract?.contract_number || ''
  const contractTotalAmount = (automationRecord.value?.items || []).reduce((total, item) => {
    const monthly = (Number(item.daily_hours) || 0) * (Number(item.device_count) || 0) * 30 * (Number(item.unit_price) || 0)
    return total + monthly * (Number(automationRecord.value?.period_months) || 1)
  }, 0)
  const values = {
    contractor_name: partyName,
    party_name: partyName,
    start_date: form.value.start_date ? toJalali(form.value.start_date, 'short') : '',
    end_date: form.value.end_date ? toJalali(form.value.end_date, 'short') : '',
    contract_number: form.value.contract_number || '',
    subject: form.value.subject || '',
    duration_months: automationRecord.value?.period_months || '',
    contract_type: categoryOptions.find(option => option.value === form.value.contract_category)?.label || '',
    national_id: contractor.national_id || '',
    address: contractor.address || '',
    phone: contractor.phone || '',
    device_count: deviceCount || '',
    work_hours: dailyWorkHours || '',
    monthly_hours: monthlyHours || '',
    employer_contract_number: employerContractNumber,
    contract_total_amount: contractTotalAmount || '',
  }
  return {
    ...values,
    'نام_پیمانکار': values.contractor_name,
    'طرف_قرارداد': values.party_name,
    'تاریخ_شروع': values.start_date,
    'تاریخ_پایان': values.end_date,
    'شماره_قرارداد': values.contract_number,
    'موضوع_قرارداد': values.subject,
    'مدت_قرارداد': values.duration_months,
    'نوع_قرارداد': values.contract_type,
    'شماره_ملی': values.national_id,
    'آدرس': values.address,
    'تلفن': values.phone,
    'تعداد_دستگاه': values.device_count,
    'ساعت_کار': values.work_hours,
    'ساعت_در_ماه': values.monthly_hours,
    'شماره_قرارداد_کارفرمایی': values.employer_contract_number,
    'جمع_کل_قرارداد': values.contract_total_amount,
  }
})

const replaceMinuteVariables = (content, variables) => String(content || '').replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (token, key) => {
  const value = variables[key.trim()]
  return value === undefined ? token : escapeHtml(value)
})

const renderMinuteTemplate = (content) => {
  const doc = new DOMParser().parseFromString(String(content || ''), 'text/html')
  const deviceItems = (automationRecord.value?.items || []).filter(item => (Number(item.device_count) || 0) > 0)
  doc.querySelectorAll('tr').forEach(row => {
    const rowHtml = row.outerHTML
    if (!rowHtml.includes('{{#devices}}') || !rowHtml.includes('{{/devices}}')) return

    const expandedRows = deviceItems.map((item, index) => {
      const count = Number(item.device_count) || 1
      const dailyHours = (Number(item.daily_hours) || 0) * count
      const monthlyHours = dailyHours * 30
      const hourlyRate = Number(item.unit_price) || 0
      const monthlyAmount = monthlyHours * hourlyRate
      const variables = {
        row_number: index + 1,
        device_type: item.description || '',
        operation_type: item.operation_type || '',
        daily_hours: dailyHours,
        shift_hours: dailyHours,
        monthly_hours: monthlyHours,
        hourly_rate: hourlyRate,
        monthly_amount: monthlyAmount,
        total_amount: monthlyAmount * (Number(automationRecord.value?.period_months) || 1),
        'ردیف': index + 1,
        'نوع_دستگاه': item.description || '',
        'نوع_عملیات': item.operation_type || '',
        'کارکرد_شیفت': dailyHours,
        'کارکرد_روزانه': dailyHours,
        'کارکرد_ماهانه': monthlyHours,
        'مبلغ_هر_ساعت': hourlyRate,
        'مبلغ_ماهانه': monthlyAmount,
        'مبلغ_کل': monthlyAmount * (Number(automationRecord.value?.period_months) || 1),
      }
      return replaceMinuteVariables(rowHtml, variables)
        .replace('{{#devices}}', '').replace('{{/devices}}', '')
    })
    row.outerHTML = expandedRows.join('')
  })
  return replaceMinuteVariables(doc.body.innerHTML, minuteVariables.value)
}

const insertMinute = () => {
  const minute = minutes.value.find(item => String(item.id) === String(selectedMinuteId.value))
  if (!minute) return
  const raw = renderMinuteTemplate(minute.content || '')
  const html = BLOCK_HTML.test(raw) ? raw : `<p>${raw}</p>`
  const quill = editorQuill.value
  if (quill) {
    // درج از طریق خود Quill تا جدول‌ها به قالب جدول ویرایشگر تبدیل شوند
    quill.clipboard.dangerouslyPasteHTML(Math.max(quill.getLength() - 1, 0), html, 'user')
  } else {
    form.value.content = `${form.value.content || ''}${html}`
  }
  selectedMinuteId.value = null
}

const stripHtml = (html) => {
  if (!html) return ''
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return doc.body.textContent || ''
}
const plainTextLength = computed(() => stripHtml(form.value.content).length)
const pageEstimate = computed(() => Math.max(1, Math.ceil(plainTextLength.value / 1500)))

/* ───────── بارگذاری داده‌ها ───────── */
const loadMinutes = async () => {
  try {
    const { data } = await api.get('/contract-minutes', { params: { contract_category: form.value.contract_category } })
    minutes.value = data.data || []
  } catch { minutes.value = [] }
}

const loadOrganizationalUnits = async () => {
  try {
    const { data } = await api.get('/organizational-units', { params: { is_active: 1, per_page: 500 } })
    organizationalUnits.value = data.data || []
  } catch { organizationalUnits.value = [] }
}

const loadEmployerContracts = async () => {
  try {
    const { data } = await api.get('/contracts', { params: { type: 'upstream', per_page: 100 } })
    employerContracts.value = (data.data || [])
        .filter(contract => ['active', 'expiring'].includes(contract.status))
        .map(contract => ({ ...contract, label: `${contract.contract_number} — ${contract.subject}` }))
  } catch { employerContracts.value = [] }
}

const loadEmployerItems = async (contractId) => {
  if (!contractId) {
    employerItems.value = []
    return
  }
  try {
    const { data } = await api.get(`/contracts/${contractId}`)
    employerItems.value = (data.data?.items || []).map(item => ({
      ...item,
      label: `${item.item_code} — ${item.description} (مانده ${item.remaining_framework_quantity ?? item.device_count ?? 'نامشخص'} دستگاه)`,
    }))
  } catch {
    // مقدار قبلی حفظ می‌شود تا شکست در به‌روزرسانی، هشدارهای موجود را پنهان نکند.
  }
}

const refreshSuggestedContractNumber = async () => {
  if (form.value.type !== 'downstream') return
  try {
    const { data } = await api.get('/contract-number-suggestion', { params: { type: 'downstream' } })
    if (form.value.type === 'downstream') form.value.contract_number = data.data.contract_number
  } catch {
    if (form.value.type === 'downstream') form.value.contract_number = ''
  }
}

watch(() => form.value.contract_category, loadMinutes, { immediate: true })
watch(() => form.value.type, (type) => {
  refreshSuggestedContractNumber()
  if (type === 'upstream') {
    form.value.items = form.value.items.map((item, index) => ({
      ...item,
      item_code: String(index + 1),
      duration_months: durationMonths.value,
      total_price: (Number(item.quantity) || 0) * (Number(item.unit_price) || 0) * (Number(item.device_count) || 0) * durationMonths.value,
    }))
  }
}, { immediate: true })
watch(() => form.value.parent_contract_id, loadEmployerItems)

onMounted(async () => {
  loadOrganizationalUnits()
  loadEmployerContracts()
  try {
    await partyStore.fetchContractors()
  } catch (error) {
    console.error('خطا در دریافت فهرست پیمانکاران:', error)
    showToast({ severity: 'error', summary: 'خطا در دریافت پیمانکاران', detail: 'فهرست طرف‌های قرارداد دریافت نشد.', life: 5000 })
  }
})

/* ───────── طرف قرارداد و واحد ───────── */
const partyFilterFields = [
  'name', 'national_id', 'national_code', 'nationalId', 'nationalCode',
  'code', 'title', 'Title', 'Name',
]
const partySuggestions = computed(() => partyStore.contractors ?? [])
const selectedParty = computed(() =>
    partySuggestions.value.find(party => String(party.id) === String(form.value.party_id)) ?? null,
)
const selectedUnit = computed(() =>
    organizationalUnits.value.find(unit => String(unit.id) === String(form.value.unit_id)) ?? null,
)

/* ───────── واکشی از اتوماسیون ───────── */
const registerImportedParty = async (contractor) => {
  const existing = contractor.existing_party
  contractor.phone ||= existing?.phone || ''
  contractor.address ||= existing?.address || ''
  if (!contractor.name?.trim()) throw new Error('نام پیمانکار در نامه خالی است.')
  if (!/^09\d{9}$/.test(latinDigits(contractor.phone))) throw new Error('برای ثبت پیمانکار، شماره موبایل معتبر با 09 و 11 رقم لازم است.')
  contractor.account_number ||= existing?.bank_account || ''
  contractor.account_holder_name ||= existing?.bank_account_holder || ''
  contractor.bank_name ||= existing?.bank_name || ''

  const partyData = {
    name: contractor.name,
    national_id: latinDigits(existing?.national_id || contractor.national_id) || null,
    phone: latinDigits(contractor.phone) || null,
    address: contractor.address || null,
    type: existing?.type || 'real',
    role: existing?.role === 'employer' ? 'both' : (existing?.role || 'contractor'),
    bank_account: latinDigits(contractor.account_number) || null,
    bank_account_holder: contractor.account_holder_name || null,
    bank_name: contractor.bank_name || null,
  }
  const party = existing
      ? await partyStore.updateParty(existing.id, partyData)
      : await partyStore.createParty(partyData)

  contractor.existing_party = party
  form.value.party_id = party.id
  const optionIndex = partyStore.contractorsList.findIndex(item => String(item.id) === String(party.id))
  if (optionIndex < 0) partyStore.contractorsList.push({ ...party, role: party.role || 'contractor' })
  else partyStore.contractorsList[optionIndex] = { ...party, role: party.role || 'contractor' }
  return party
}

const importAutomationRecord = async () => {
  if (!entityNumber.value.trim()) return
  importLoading.value = true
  importError.value = ''
  try {
    const { data } = await api.get('/contracts/automation-import', { params: { entity_number: entityNumber.value.trim() } })
    const record = data.data
    await registerImportedParty(record.contractor)
    automationRecord.value = record
    form.value.subject = record.subject || ''
    form.value.contract_category = 'hourly'
    form.value.description = [
      record.descriptions,
      record.arrival_date ? `تاریخ ورود: ${record.arrival_date}` : null,
      `تعداد دستگاه: ${record.number_of_devices}`,
      `مدت قرارداد: ${record.period_months} ماه`,
    ].filter(Boolean).join('\n')
    form.value.start_date = record.start_date
    form.value.end_date = record.end_date
    form.value.parent_contract_id = record.parent_contract?.id || null
    form.value.items = record.items || []

    await loadEmployerContracts()
  } catch (error) {
    importError.value = error.response?.data?.message || error.message || 'واکشی اطلاعات از اتوماسیون انجام نشد.'
  } finally {
    importLoading.value = false
  }
}

const resetAutomationImport = () => {
  automationRecord.value = null
  entryMode.value = null
  entityNumber.value = ''
}

const changeEntryMode = () => {
  if (automationRecord.value) resetAutomationImport()
  else entryMode.value = null
}

/* ───────── محاسبه‌ها ───────── */
const totalAmount = computed(() =>
    form.value.items.reduce((sum, item) => {
      const explicitTotal = item.total_price
      return sum + (explicitTotal !== null && explicitTotal !== undefined && explicitTotal !== ''
          ? (parseFloat(explicitTotal) || 0)
          : form.value.type === 'upstream'
            ? (parseFloat(item.quantity) || 0) * (parseFloat(item.unit_price) || 0) * (Number(item.device_count) || 0) * (Number(item.duration_months) || durationMonths.value)
            : (parseFloat(item.quantity) || 0) * (parseFloat(item.unit_price) || 0) * (Number(automationRecord.value?.period_months) || 1))
    }, 0),
)

const deviceCountOverageWarnings = computed(() => {
  const grouped = new Map()
  for (const item of form.value.items) {
    if (!item.employer_contract_item_id) continue
    const id = String(item.employer_contract_item_id)
    grouped.set(id, (grouped.get(id) || 0) + (Number(item.device_count) || 0))
  }
  return [...grouped.entries()].flatMap(([id, count]) => {
    const source = employerItems.value.find(item => String(item.id) === id)
    const limit = source?.remaining_framework_quantity ?? source?.device_count ?? (String(source?.unit || '').includes('دستگاه') ? Number(source?.quantity) : null)
    if (!source || count < 1) return []
    if (limit === null || limit === undefined) return [`ردیف «${source.description || source.item_code}» سقف دستگاه ثبت‌شده ندارد.`]
    return count > Number(limit)
        ? [`ردیف «${source.description || source.item_code}»: ${count} دستگاه درخواستی، از ${limit} دستگاه باقیمانده بیشتر است.`]
        : []
  })
})

const progressWidth = computed(() => `${(currentStep.value / (steps.length - 1)) * 100}%`)

/* ───────── اعتبارسنجی و ناوبری ───────── */
const validateStep = (step) => {
  errors.value = {}

  if (step === 0) {
    if (!form.value.subject) errors.value.subject = 'موضوع الزامی است'
    if (!form.value.party_id && !automationRecord.value) errors.value.party_id = 'طرف قرارداد الزامی است'
    if (automationRecord.value && !automationRecord.value.contractor?.name?.trim()) errors.value.party_id = 'نام پیمانکار در اطلاعات واکشی‌شده الزامی است'
    if (automationRecord.value && !/^09\d{9}$/.test(latinDigits(automationRecord.value.contractor?.phone))) errors.value.party_id = 'شماره موبایل پیمانکار باید با 09 و 11 رقم وارد شود'
    if (!form.value.start_date) errors.value.start_date = 'تاریخ شروع الزامی است'
    if (!form.value.end_date) errors.value.end_date = 'تاریخ پایان الزامی است'
    if (!form.value.unit_id) errors.value.unit_id = 'دستگاه نظارت را انتخاب کنید'
    if (!form.value.contract_number?.trim()) errors.value.contract_number = 'شماره قرارداد را وارد کنید'
    if (form.value.type === 'downstream' && !/^\d{4}\/\d+$/.test(form.value.contract_number.trim())) errors.value.contract_number = 'شماره پیمانکاری باید به شکل سال/شماره باشد، مانند 1405/100'
    if (form.value.type === 'downstream' && !form.value.parent_contract_id) errors.value.parent_contract_id = 'قرارداد کارفرمایی متناظر را انتخاب کنید'
  }

  if (step === 1) {
    if (!form.value.items.length) {
      errors.value.items = 'حداقل یک آیتم باید ثبت شود'
    } else if (form.value.items.some(item => !Number.isInteger(Number(item.device_count)) || Number(item.device_count) < 1)) {
      errors.value.items = 'تعداد دستگاه برای همه آیتم‌ها را به‌صورت عدد صحیح و حداقل ۱ وارد کنید'
    } else if (form.value.parent_contract_id && form.value.items.some(item => !item.employer_contract_item_id)) {
      errors.value.items = 'برای هر آیتم، ردیف متناظر قرارداد کارفرمایی را انتخاب کنید'
    }
    if (form.value.type === 'upstream' && form.value.items.some(item => !(Number(item.unit_price) >= 0))) {
      errors.value.items = 'بهای واحد را برای همه آیتم‌ها وارد کنید.'
    }
    if (form.value.type === 'upstream' && form.value.items.some(item => !String(item.description || '').trim())) {
      errors.value.items = 'شرح فعالیت را برای همه آیتم‌ها وارد کنید.'
    }
  }

  if (step === 2 && form.value.type === 'upstream' && !contractFile.value) {
    errors.value.contract_file = 'فایل اسکن‌شده قرارداد نهایی و امضاشده را بارگذاری کنید.'
  }

  return Object.keys(errors.value).length === 0
}

const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })

const nextStep = async () => {
  if (!validateStep(currentStep.value)) return
  if (currentStep.value === 2 && form.value.parent_contract_id) {
    await loadEmployerItems(form.value.parent_contract_id)
  }
  currentStep.value++
  scrollToTop()
}

const prevStep = () => {
  errors.value = {}
  currentStep.value--
  scrollToTop()
}

const goToStep = (idx) => {
  if (idx < currentStep.value) {
    errors.value = {}
    currentStep.value = idx
    scrollToTop()
  }
}

/* ───────── ثبت نهایی ───────── */
const handleSubmit = async () => {
  if (!validateStep(0)) {
    currentStep.value = 0
    return
  }
  if (!validateStep(1)) {
    currentStep.value = 1
    return
  }
  if (!validateStep(2)) {
    currentStep.value = 2
    return
  }

  loading.value = true
  try {
    if (automationRecord.value) {
      const contractor = automationRecord.value.contractor
      const partyData = {
        name: contractor.name,
        national_id: latinDigits(contractor.national_id) || null,
        phone: latinDigits(contractor.phone) || null,
        address: contractor.address || null,
        type: contractor.existing_party?.type || 'real',
        role: contractor.existing_party?.role || 'contractor',
        bank_account: latinDigits(contractor.account_number) || null,
        bank_account_holder: contractor.account_holder_name || null,
        bank_name: contractor.bank_name || null,
        is_active: true,
      }
      if (form.value.party_id) {
        await partyStore.updateParty(form.value.party_id, partyData)
      } else {
        const party = await partyStore.createParty(partyData)
        form.value.party_id = party.id
      }
    }

    const payload = { ...form.value, amount: totalAmount.value, contract_file: form.value.type === 'upstream' ? contractFile.value : null }
    await contractStore.createContract(payload)
    showToast({ severity: 'success', summary: 'قرارداد ایجاد شد', life: 3000 })
    await router.push('/contracts')
  } catch (err) {
    const validationErrors = err.response?.status === 422 ? err.response?.data?.errors || {} : {}
    if (Object.keys(validationErrors).length) {
      errors.value = Object.fromEntries(Object.entries(validationErrors).map(([key, messages]) => [key, Array.isArray(messages) ? messages.join('، ') : String(messages)]))
    }
    const detail = Object.values(validationErrors).flat().join('، ') || err.response?.data?.message || err.message || 'ثبت قرارداد انجام نشد.'
    showToast({ severity: 'error', summary: err.response?.status === 422 ? 'اطلاعات معتبر نیست' : 'خطا', detail, life: 7000 })
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
/* ═══════ توکن‌ها (همان پالت قبلی) ═══════ */
.create-page {
  --accent: oklch(45% 0.15 250);
  --accent-dark: oklch(38% 0.17 250);
  --accent-soft: oklch(45% 0.15 250 / 0.10);
  --accent-ring: oklch(45% 0.15 250 / 0.16);
  --green: oklch(55% 0.15 155);
  --green-soft: oklch(55% 0.15 155 / 0.10);
  --surface: oklch(100% 0 0);
  --bg: oklch(97.5% 0.008 250);
  --border: oklch(90% 0.008 250);
  --border-strong: oklch(78% 0.010 250);
  --text-main: oklch(20% 0.012 250);
  --text-muted: oklch(46% 0.012 250);
  --text-subtle: oklch(62% 0.010 250);
  --danger: oklch(50% 0.20 25);
  --danger-bg: oklch(97% 0.04 25);
  --danger-border: oklch(85% 0.08 25);
  --success: oklch(42% 0.14 145);
  --success-bg: oklch(97% 0.04 145);
  --success-border: oklch(82% 0.10 145);
  --info: oklch(50% 0.12 220);
  --info-bg: oklch(97% 0.03 220);
  --info-border: oklch(85% 0.07 220);

  min-height: 100dvh;
  padding: 20px 24px 0;
  background: var(--bg);
  color: var(--text-main);
  direction: rtl;
}

/* پوسته عریض‌تر برای فضای بیشتر مراحل */
.create-shell { display: flex; flex-direction: column; gap: 18px; max-width: 1480px; margin: 0 auto; }

/* ═══════ هدر ═══════ */
.page-header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 14px; padding: 16px 20px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
.header-main { display: flex; align-items: center; gap: 14px; }
.header-icon { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 12px; color: #fff; background: linear-gradient(135deg, var(--accent), var(--accent-dark)); font-size: 19px; }
.page-header h1 { margin: 0; font-size: 20px; font-weight: 800; }
.page-header p { margin: 3px 0 0; color: var(--text-muted); font-size: 13px; }
.header-actions { display: flex; align-items: center; gap: 8px; }

/* ═══════ پنل‌ها ═══════ */
.panel { border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
.panel-head { display: flex; align-items: center; gap: 14px; padding: 18px 24px; border-bottom: 1px solid var(--border); }
.panel-head h2 { margin: 0; font-size: 16px; font-weight: 800; }
.panel-head p { margin: 3px 0 0; color: var(--text-muted); font-size: 12.5px; line-height: 1.8; }
.panel-icon { display: grid; place-items: center; flex: 0 0 42px; width: 42px; height: 42px; border-radius: 12px; color: var(--accent); background: var(--accent-soft); font-size: 17px; }
.panel-icon.gold { color: var(--green); background: var(--green-soft); }
.panel-body { padding: 24px; }
.stack { display: flex; flex-direction: column; gap: 16px; }

/* ═══════ انتخاب روش ورود ═══════ */
.entry-options { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; }
.entry-card { display: grid; gap: 8px; justify-items: start; padding: 22px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); text-align: right; font: inherit; cursor: pointer; transition: border-color .15s, box-shadow .15s; }
.entry-card:hover { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.entry-card strong { font-size: 15px; }
.entry-card small { color: var(--text-muted); font-size: 12.5px; line-height: 1.9; }
.entry-card-icon { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 12px; color: var(--accent); background: var(--accent-soft); font-size: 18px; }
.entry-card-icon.alt { color: var(--green); background: var(--green-soft); }
.import-box { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 14px; }
.import-field { flex: 1; min-width: 260px; }
.import-actions { display: flex; align-items: center; gap: 8px; }
.import-error { flex-basis: 100%; margin: 0; }

/* ═══════ اطلاع‌رسانی‌ها ═══════ */
.notice { display: flex; align-items: flex-start; gap: 10px; padding: 12px 16px; border: 1px solid; border-radius: 12px; font-size: 13px; line-height: 1.9; }
.notice i { margin-top: 5px; }
.notice-success { color: var(--success); background: var(--success-bg); border-color: var(--success-border); }
.notice-info { color: var(--text-muted); background: var(--info-bg); border-color: var(--info-border); }
.notice-info i { color: var(--info); }
.notice strong { color: var(--text-main); }
.warn-list { display: grid; gap: 4px; }
.warn-list p { margin: 0; }

/* ═══════ استپر ═══════ */
.stepper { position: relative; padding: 10px 12px 14px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
.stepper-list { display: flex; gap: 8px; margin: 0; padding: 0; list-style: none; }
.stepper-li { flex: 1; min-width: 0; }
.step { display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border: 1px solid transparent; border-radius: 10px; background: transparent; font: inherit; text-align: right; cursor: pointer; transition: background-color .15s, border-color .15s; }
.step:disabled { cursor: default; }
.step:not(:disabled):hover { background: var(--bg); }
.step.active { border-color: var(--accent); background: var(--accent-soft); }
.step-dot { display: grid; place-items: center; flex: 0 0 34px; width: 34px; height: 34px; border: 2px solid var(--border-strong); border-radius: 50%; color: var(--text-muted); background: var(--surface); font-size: 13px; font-weight: 700; }
.step.active .step-dot { border-color: var(--accent); color: #fff; background: var(--accent); }
.step.done .step-dot { border-color: var(--success); color: #fff; background: var(--success); }
.step-text { display: grid; min-width: 0; }
.step-text small { color: var(--text-subtle); font-size: 11px; }
.step-text b { overflow: hidden; font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.step.active .step-text b { color: var(--accent); }
.stepper-track { position: absolute; inset-inline: 12px; bottom: 6px; height: 3px; overflow: hidden; border-radius: 3px; background: var(--border); }
.stepper-progress { height: 100%; border-radius: 3px; background: linear-gradient(90deg, var(--accent), var(--green)); transition: width .35s ease; }

/* ═══════ فرم و فیلدها ═══════ */
.create-form { display: flex; flex-direction: column; gap: 16px; }
.grid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 18px 16px; }
.col-4 { grid-column: span 4; }
.col-6 { grid-column: span 6; }
.col-8 { grid-column: span 8; }
.col-12 { grid-column: span 12; }
.field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.field-label { display: flex; align-items: center; gap: 4px; color: var(--text-main); font-size: 13px; font-weight: 700; }
.required { color: var(--danger); }
.field-hint { color: var(--text-muted); font-size: 11.5px; line-height: 1.7; }
.field-error { display: flex; align-items: center; gap: 5px; margin: 0; color: var(--danger); font-size: 12px; }
.field-error i { font-size: 12px; }
.items-error { padding: 10px 14px; border: 1px solid var(--danger-border); border-radius: 10px; background: var(--danger-bg); }

.field-control.p-inputtext,
.field-control.p-select,
.field-control.p-textarea { width: 100%; min-height: 44px; border-radius: 10px; font-size: 13.5px; }
.field-control.p-textarea { padding: 12px 14px; min-height: 96px; }
.field-control.p-inputtext:focus,
.field-control.p-select.p-focus,
.field-control.p-textarea:focus { box-shadow: 0 0 0 3px var(--accent-ring); }

.subsection { margin-top: 26px; padding: 18px; border: 1px dashed var(--border-strong); border-radius: 12px; background: var(--bg); }
.subsection h3 { display: flex; align-items: center; gap: 8px; margin: 0 0 14px; font-size: 14px; font-weight: 800; }
.subsection h3 i { color: var(--accent); }

.form-step { animation: step-in .2s ease; }
@keyframes step-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }

/* ═══════ مرحله متن قرارداد ═══════ */
.editor-tools { display: flex; flex-wrap: wrap; gap: 10px 20px; padding: 12px 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg); }
.tool-group { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.tool-group + .tool-group { padding-inline-start: 20px; border-inline-start: 1px solid var(--border-strong); }
.tool-title { display: inline-flex; align-items: center; gap: 6px; color: var(--text-main); font-size: 13px; font-weight: 700; }
.tool-title i { color: var(--accent); }
.minute-select { min-width: 240px; }
.signed-contract-upload { display: grid; gap: 8px; max-width: 760px; }
.contract-file-preview { display: grid; place-items: center; min-height: 220px; max-height: 640px; overflow: auto; border: 1px solid var(--border); border-radius: 12px; background: var(--bg); }
.contract-file-preview iframe { width: 100%; height: 600px; border: 0; }
.contract-file-preview img { display: block; max-width: 100%; max-height: 600px; object-fit: contain; }

.contract-editor { width: 100%; overflow: hidden; border: 1px solid var(--border-strong); border-radius: 12px; background: var(--surface); direction: rtl; }
.contract-editor :deep(.p-editor-toolbar) { display: flex; flex-wrap: wrap; gap: 4px; padding: 8px 10px; border: 0; border-bottom: 1px solid var(--border); background: var(--bg); direction: rtl; }
.contract-editor :deep(.p-editor-toolbar .ql-formats) { margin: 2px 4px; }
.contract-editor :deep(.p-editor-content) { border: 0; }
.contract-editor :deep(.ql-container) { font-family: inherit; font-size: 14.5px; }
.contract-editor :deep(.ql-editor) { padding: 28px 36px; color: var(--text-main); font-family: Tahoma, Arial, sans-serif; font-size: 14.5px; line-height: 2.1; direction: rtl; text-align: right; }
.contract-editor :deep(.ql-editor.ql-blank::before) { right: 36px; left: auto; color: var(--text-subtle); font-style: normal; text-align: right; content: 'متن قرارداد را اینجا وارد کنید...'; }
.contract-editor :deep(.ql-editor ol),
.contract-editor :deep(.ql-editor ul) { padding-right: 1.5em; padding-left: 0; }
.contract-editor :deep(.ql-editor a) { color: var(--accent); text-decoration: underline; }

/* جدول‌ها (مینوت‌های دارای جدول) */
.contract-editor :deep(.ql-editor table) { width: 100%; margin: 14px 0; border-collapse: collapse; table-layout: fixed; direction: rtl; }
.contract-editor :deep(.ql-editor td),
.contract-editor :deep(.ql-editor th) { padding: 8px 10px; border: 1px solid var(--border-strong); vertical-align: top; line-height: 1.9; overflow-wrap: anywhere; }
.contract-editor :deep(.ql-editor tr:first-child td) { background: var(--bg); font-weight: 700; }

.editor-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 18px; color: var(--text-muted); font-size: 12px; }
.editor-meta i { margin-inline-end: 4px; }
.meta-warn { flex: 1; }

/* ═══════ خلاصه مرحله آخر ═══════ */
.summary-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; margin: 0; }
.summary-item { display: grid; gap: 4px; padding: 14px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg); }
.summary-item.wide { grid-column: 1 / -1; }
.summary-item dt { color: var(--text-subtle); font-size: 12px; }
.summary-item dd { margin: 0; font-size: 14px; font-weight: 700; line-height: 1.8; }
.summary-item.highlight { border-color: var(--success-border); background: var(--success-bg); }
.summary-item.highlight dd { color: var(--success); font-variant-numeric: tabular-nums; }
.ltr-right { text-align: right; }

/* ═══════ نوار پایین ═══════ */
.form-footer { position: sticky; bottom: 0; z-index: 10; display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 -8px; padding: 14px 20px; border: 1px solid var(--border); border-radius: 14px 14px 0 0; background: rgba(255, 255, 255, .95); backdrop-filter: blur(6px); box-shadow: 0 -6px 18px rgba(23, 32, 51, .06); }
.footer-side { display: flex; align-items: center; gap: 8px; min-width: 140px; }
.footer-end { justify-content: flex-end; }
.footer-progress { color: var(--text-muted); font-size: 12.5px; }

/* ═══════ دسترس‌پذیری ═══════ */
.step:focus-visible, .entry-card:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) {
  .form-step { animation: none; }
  .stepper-progress, .step, .entry-card { transition: none; }
}

/* ═══════ ریسپانسیو ═══════ */
@media (max-width: 1100px) {
  .col-4 { grid-column: span 6; }
  .col-8 { grid-column: span 12; }
  .tool-group + .tool-group { padding-inline-start: 0; border-inline-start: 0; }
}
@media (max-width: 760px) {
  .create-page { padding: 12px 12px 0; }
  .page-header { padding: 14px; }
  .panel-head, .panel-body { padding: 16px; }
  .grid { gap: 16px 12px; }
  .col-4, .col-6, .col-8 { grid-column: span 12; }
  .stepper-list { flex-direction: column; }
  .stepper-track { display: none; }
  .contract-editor :deep(.ql-editor) { padding: 18px 16px; }
  .form-footer { margin: 0 -4px; padding: 12px; }
  .footer-progress { display: none; }
  .footer-side { min-width: 0; }
  .minute-select { min-width: 0; width: 100%; }
}
</style>
