$services = @(
    "catalog-api",
    "upload-service",
    "transcode-worker",
    "thumbnail-worker",
    "notification-service",
    "watch-event-ingestion",
    "analytics-aggregator",
    "recommendation-service",
    "storage-placement"
)

$jwtSecretYaml = @"

app:
  jwt:
    secret: `${JWT_SECRET:my-super-secret-key-change-in-production-256bit-min-length}
"@

$jwtServiceJava = @"
package com.video.streaming.[PKG_NAME].security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.util.Date;
import java.util.function.Function;

@Service
public class JwtService {

    @Value("`${app.jwt.secret}")
    private String secretKey;

    public String extractUsername(String token) {
        return extractClaim(token, Claims::getSubject);
    }

    public <T> T extractClaim(String token, Function<Claims, T> claimsResolver) {
        final Claims claims = extractAllClaims(token);
        return claimsResolver.apply(claims);
    }

    public boolean isTokenValid(String token) {
        return !isTokenExpired(token);
    }

    private boolean isTokenExpired(String token) {
        return extractExpiration(token).before(new Date());
    }

    private Date extractExpiration(String token) {
        return extractClaim(token, Claims::getExpiration);
    }

    private Claims extractAllClaims(String token) {
        return Jwts.parser()
                .verifyWith(getSignInKey())
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    private SecretKey getSignInKey() {
        byte[] keyBytes = Decoders.BASE64.decode(secretKey);
        return Keys.hmacShaKeyFor(keyBytes);
    }
}
"@

$jwtAuthFilterJava = @"
package com.video.streaming.[PKG_NAME].security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Collections;

@Component
@RequiredArgsConstructor
public class JwtAuthFilter extends OncePerRequestFilter {

    private final JwtService jwtService;

    @Override
    protected void doFilterInternal(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull FilterChain filterChain
    ) throws ServletException, IOException {
        
        final String authHeader = request.getHeader("Authorization");
        final String jwt;
        final String userEmail;

        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }
        
        jwt = authHeader.substring(7);
        
        try {
            userEmail = jwtService.extractUsername(jwt);
            
            if (userEmail != null && SecurityContextHolder.getContext().getAuthentication() == null) {
                if (jwtService.isTokenValid(jwt)) {
                    UsernamePasswordAuthenticationToken authToken = new UsernamePasswordAuthenticationToken(
                            userEmail,
                            null,
                            Collections.emptyList() // Assuming no roles required for internal service endpoints for now
                    );
                    authToken.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                    SecurityContextHolder.getContext().setAuthentication(authToken);
                }
            }
        } catch (Exception e) {
            // Ignore invalid token, SecurityContext won't be set and access will be denied
        }
        
        filterChain.doFilter(request, response);
    }
}
"@

$securityConfigJava = @"
package com.video.streaming.[PKG_NAME].security;

import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
@EnableWebSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final JwtAuthFilter jwtAuthFilter;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .cors(org.springframework.security.config.Customizer.withDefaults())
                .csrf(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/actuator/health", "/swagger-ui/**", "/v3/api-docs/**").permitAll()
                        .anyRequest().authenticated()
                )
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public org.springframework.web.cors.CorsConfigurationSource corsConfigurationSource() {
        org.springframework.web.cors.CorsConfiguration configuration = new org.springframework.web.cors.CorsConfiguration();
        configuration.setAllowedOrigins(java.util.List.of("*"));
        configuration.setAllowedMethods(java.util.List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(java.util.List.of("Authorization", "Cache-Control", "Content-Type"));
        org.springframework.web.cors.UrlBasedCorsConfigurationSource source = new org.springframework.web.cors.UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}
"@

$dependencyXml = @"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-security</artifactId>
        </dependency>
        <dependency>
            <groupId>io.jsonwebtoken</groupId>
            <artifactId>jjwt-api</artifactId>
        </dependency>
        <dependency>
            <groupId>io.jsonwebtoken</groupId>
            <artifactId>jjwt-impl</artifactId>
        </dependency>
        <dependency>
            <groupId>io.jsonwebtoken</groupId>
            <artifactId>jjwt-jackson</artifactId>
        </dependency>
"@

foreach ($service in $services) {
    Write-Host "Processing $service..."
    $pkgName = $service.Replace("-", "")
    
    # 1. Update application.yml
    $ymlPath = "d:\VideoStreaming Platform\$service\src\main\resources\application.yml"
    if (Test-Path $ymlPath) {
        $content = Get-Content $ymlPath -Raw
        if ($content -notmatch "app:") {
            Add-Content -Path $ymlPath -Value $jwtSecretYaml
        }
    }

    # 2. Add dependencies to pom.xml
    $pomPath = "d:\VideoStreaming Platform\$service\pom.xml"
    if (Test-Path $pomPath) {
        $pomContent = Get-Content $pomPath -Raw
        if ($pomContent -notmatch "spring-boot-starter-security") {
            $pomContent = $pomContent -replace "</dependencies>", "$dependencyXml`n    </dependencies>"
            Set-Content -Path $pomPath -Value $pomContent
        }
    }

    # 3. Create security package and classes
    $securityDir = "d:\VideoStreaming Platform\$service\src\main\java\com\video\streaming\$pkgName\security"
    New-Item -ItemType Directory -Force -Path $securityDir | Out-Null
    
    $jwtServiceContent = $jwtServiceJava -replace "\[PKG_NAME\]", $pkgName
    Set-Content -Path "$securityDir\JwtService.java" -Value $jwtServiceContent

    $jwtFilterContent = $jwtAuthFilterJava -replace "\[PKG_NAME\]", $pkgName
    Set-Content -Path "$securityDir\JwtAuthFilter.java" -Value $jwtFilterContent

    $secConfigContent = $securityConfigJava -replace "\[PKG_NAME\]", $pkgName
    Set-Content -Path "$securityDir\SecurityConfig.java" -Value $secConfigContent
}

Write-Host "Done setting up JWT for services."
