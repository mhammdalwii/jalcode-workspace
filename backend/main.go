package main

import (
	"jalcode-api/config"
	"jalcode-api/controllers"
	"jalcode-api/docs"
	"jalcode-api/middleware"
	"jalcode-api/models"
	"jalcode-api/routes"
	"jalcode-api/utils"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"
	"golang.org/x/crypto/bcrypt"

	_ "jalcode-api/docs"
)

// @title Jalcode API Documentation
// @version 1.0
// @description REST API terpusat untuk sistem manajemen Tim dan Proyek Klien Jalcode.
// @BasePath /
// @securityDefinitions.apikey BearerAuth
// @in header
// @name Authorization
func main() {
	env := os.Getenv("APP_ENV")

	if env == "production" {
		docs.SwaggerInfo.Host = "api.jalcode.id"
		docs.SwaggerInfo.Schemes = []string{"https"}
		log.Println("🌍 Swagger Mode: PRODUCTION (api.jalcode.id)")
	} else {
		docs.SwaggerInfo.Host = "localhost:8080"
		docs.SwaggerInfo.Schemes = []string{"http"}
		log.Println("💻 Swagger Mode: LOCAL (localhost:8080)")
	}

	config.ConnectDatabase()
	// Dicek setelah ConnectDatabase karena .env baru dimuat di sana (godotenv.Load).
	checkJWTSecrets()
	checkEncryptionKey()
	config.ConnectRedis()
	log.Println("Memulai migrasi database...")
	errMigrate := config.DB.AutoMigrate(
		&models.TeamMember{},
		&models.Project{},
		&models.Client{},
		&models.Mentee{},
		&models.Task{},
		&models.Attachment{},
		&models.Credential{},
		&models.ActivityLog{},
		&models.ContentPlan{},
		&models.Invoice{},
		&models.AgencyProfile{},
		&models.InvoiceItem{},
		&models.Pricelist{},
		&models.Category{},
		&models.ProfitSharing{},
		&models.ProjectRequirement{},
		&models.RequirementFeature{},
		&models.MeetingNote{},
		&models.MeetingActionItem{},
		&models.TaskComment{},
		&models.ContentComment{},
		&models.SignatureRequest{},
		&models.MemberSignature{},
		&models.FinanceAccount{},
		&models.FinanceTransaction{},
		&models.FinancePeriodLock{},
		&models.Quotation{},
		&models.TaskTemplate{},
		&models.Notification{},
	)

	if errMigrate != nil {
		log.Fatal("💥 GAGAL MIGRASI DATABASE:", errMigrate)
	} else {
		log.Println("✅ MIGRASI DATABASE SUKSES!")
	}

	// Tugas lama hanya punya centang is_done: samakan ke kolom status yang baru.
	config.DB.Exec("UPDATE tasks SET status = 'done', completed_at = COALESCE(completed_at, updated_at) WHERE is_done = true AND status <> 'done'")
	config.DB.Exec("ALTER TABLE meeting_action_items DROP COLUMN IF EXISTS pic_id CASCADE;")
	migrateLegacyCredentials()

	var count int64
	config.DB.Model(&models.TeamMember{}).Count(&count)
	if count == 0 {
		// Password akun awal: dari env ADMIN_INITIAL_PASSWORD, atau dibuat acak dan dicetak sekali di log.
		initialPassword := os.Getenv("ADMIN_INITIAL_PASSWORD")
		if len(initialPassword) < 8 {
			generated, err := utils.GenerateTempPassword(16)
			if err != nil {
				log.Fatal("💥 Gagal membuat password akun awal:", err)
			}
			initialPassword = generated
			log.Println("🔑 Password sementara akun Founder awal:", initialPassword, "— segera ganti setelah login.")
		}
		hashedPassword, _ := bcrypt.GenerateFromPassword([]byte(initialPassword), bcrypt.DefaultCost)

		admin := models.TeamMember{
			Name:     "Muhammad Alwi",
			Email:    "admin@jalcode.com",
			Password: string(hashedPassword),
			Role:     "Founder",
		}

		if err := config.DB.Create(&admin).Error; err != nil {
			log.Println("⚠️ Gagal membuat akun default:", err)
		} else {
			log.Println("✅ Akun Founder default berhasil dibuat di database!")
		}
	}

	r := gin.Default()
	// Kompresi gzip untuk respons API (payload dashboard jauh lebih kecil di jaringan)
	r.Use(middleware.Gzip())
	r.Use(middleware.SecurityHeaders())
	// File lampiran hanya lewat link bertanda tangan (lihat filesign), bukan folder terbuka.
	r.GET("/uploads/:name", controllers.ServeUpload)
	r.HEAD("/uploads/:name", controllers.ServeUpload)

	r.Use(cors.New(cors.Config{
		//  frontend Next.js/React yang biasanya jalan di port 3000
		// Jika nanti sudah deploy, ganti dengan domain aslimu (misal: "https://jalcode.com")
		AllowOrigins:     []string{"http://localhost:3000", "https://jalcode-workspace.vercel.app", "https://workspace.jalcode.id"},
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Authorization", "Accept"},
		ExposeHeaders:    []string{"Content-Length"},
		AllowCredentials: true,
		MaxAge:           12 * time.Hour,
	}))

	// Untuk pemantau uptime (UptimeRobot dll) dan health check deploy.
	r.GET("/api/health", controllers.HealthCheck)

	r.GET("/api/ping", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"message": "Server Go berjalan lancar! Robot CI/CD Versi 2 Aktif 🔥"})
	})

	// route tim
	routes.SetupTeamRoutes(r)
	routes.SetupProjectRoutes(r)
	routes.SetupAuthRoutes(r)
	routes.SetupClientRoutes(r)
	routes.SetupMenteeRoutes(r)
	routes.SetupTaskRoutes(r)
	routes.ContentRoutes(r)
	routes.InvoiceRoutes(r)
	routes.AgencyRoutes(r)
	routes.DashboardRoutes(r)
	routes.SetupPricelistRoutes(r)
	routes.SetupCategoryRoutes(r)
	routes.SetupMeetingRoutes(r)
	routes.SetupNotificationRoutes(r)
	routes.SetupSignatureRoutes(r)
	routes.SetupFinanceRoutes(r)
	routes.SetupQuotationRoutes(r)

	// Pengingat tenggat tugas (notifikasi "tenggat besok" & "terlambat")
	controllers.StartTaskReminders()

	// r.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))
	r.GET("/api/docs/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))
	r.GET("/api/docs", func(c *gin.Context) {
		c.Redirect(http.StatusMovedPermanently, "/api/docs/index.html")
	})

	//  server di port 8080
	r.Run(":8080")
}

// checkJWTSecrets menghentikan server jika secret JWT tidak aman.
func checkJWTSecrets() {
	// Tanpa secret, token bisa ditandatangani dengan kunci kosong (mudah dipalsukan).
	for _, key := range []string{"JWT_SECRET", "JWT_REFRESH_SECRET"} {
		switch n := len(os.Getenv(key)); {
		case n == 0:
			log.Fatalf("💥 %s belum di-set. Server tidak dijalankan.", key)
		case n < 32:
			log.Printf("⚠️  %s terlalu pendek (%d karakter). Disarankan minimal 32 karakter acak.", key, n)
		}
	}
	if os.Getenv("JWT_SECRET") == os.Getenv("JWT_REFRESH_SECRET") {
		log.Fatal("💥 JWT_SECRET dan JWT_REFRESH_SECRET harus berbeda.")
	}
}

// checkEncryptionKey menghentikan server jika ENCRYPTION_KEY tidak valid.
// Dulu kunci bawaan dipakai diam-diam; sekarang wajib diisi di .env.
func checkEncryptionKey() {
	if err := utils.CheckEncryptionKey(); err != nil {
		log.Fatalf("💥 %v. Server tidak dijalankan. Buat dengan: openssl rand -hex 16", err)
	}
	if utils.IsLegacyEncryptionKey() {
		log.Println("⚠️  ENCRYPTION_KEY sama dengan kunci bawaan lama yang tertulis di kode. Ganti dengan kunci acak.")
	}
}

// migrateLegacyCredentials mengenkripsi ulang password kredensial klien yang masih
// memakai kunci bawaan lama, supaya tetap bisa dibuka dengan ENCRYPTION_KEY dari .env.
// Aman dijalankan berulang: data yang sudah memakai kunci sekarang tidak diubah.
func migrateLegacyCredentials() {
	var creds []models.Credential
	if err := config.DB.Select("id", "password").Find(&creds).Error; err != nil {
		log.Println("⚠️  Gagal membaca kredensial untuk migrasi kunci:", err)
		return
	}
	migrated, broken := 0, 0
	for _, cred := range creds {
		newText, changed, err := utils.ReencryptLegacy(cred.Password)
		if err != nil {
			broken++
			continue
		}
		if !changed {
			continue
		}
		if err := config.DB.Model(&models.Credential{}).Where("id = ?", cred.ID).UpdateColumn("password", newText).Error; err != nil {
			log.Printf("⚠️  Gagal menyimpan kredensial #%d hasil enkripsi ulang: %v", cred.ID, err)
			continue
		}
		migrated++
	}
	if migrated > 0 {
		log.Printf("🔐 %d kredensial dienkripsi ulang dengan ENCRYPTION_KEY yang baru.", migrated)
	}
	if broken > 0 {
		log.Printf("⚠️  %d kredensial tidak bisa dibuka dengan kunci mana pun (kemungkinan dibuat dengan kunci lain).", broken)
	}
}
