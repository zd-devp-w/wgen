package com.zdwgen.app;

import android.os.Bundle;
import android.widget.Button;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import java.text.NumberFormat;
import java.util.Locale;

public class CalculatorPopupActivity extends AppCompatActivity {

    private TextView tvDisplay;
    private TextView tvConverted;
    private String currentInput = "0";
    private double rateJpyToIdr = 105.0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_calculator_popup);

        tvDisplay = findViewById(R.id.tv_display);
        tvConverted = findViewById(R.id.tv_converted);

        int[] btnIds = {
            R.id.btn_0, R.id.btn_1, R.id.btn_2, R.id.btn_3, R.id.btn_4,
            R.id.btn_5, R.id.btn_6, R.id.btn_7, R.id.btn_8, R.id.btn_9, R.id.btn_000
        };
        String[] digits = {"0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "000"};

        for (int i = 0; i < btnIds.length; i++) {
            final String digit = digits[i];
            Button btn = findViewById(btnIds[i]);
            if (btn != null) {
                btn.setOnClickListener(v -> {
                    if (currentInput.equals("0")) {
                        currentInput = digit.equals("000") ? "0" : digit;
                    } else {
                        currentInput += digit;
                    }
                    updateScreen();
                });
            }
        }

        Button btnClear = findViewById(R.id.btn_c);
        if (btnClear != null) {
            btnClear.setOnClickListener(v -> {
                currentInput = "0";
                updateScreen();
            });
        }

        Button btnBack = findViewById(R.id.btn_back);
        if (btnBack != null) {
            btnBack.setOnClickListener(v -> {
                if (currentInput.length() > 1) {
                    currentInput = currentInput.substring(0, currentInput.length() - 1);
                } else {
                    currentInput = "0";
                }
                updateScreen();
            });
        }
    }

    private void updateScreen() {
        tvDisplay.setText(currentInput);
        try {
            double val = Double.parseDouble(currentInput);
            double result = val * rateJpyToIdr;
            NumberFormat nf = NumberFormat.getNumberInstance(new Locale("id", "ID"));
            nf.setMaximumFractionDigits(0);
            tvConverted.setText("≈ Rp " + nf.format(result));
        } catch (NumberFormatException e) {
            tvConverted.setText("≈ Rp 0");
        }
    }
}