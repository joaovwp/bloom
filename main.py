import coracao
import flor
import estrela
import espiral

print("Escolha uma animação:")
print("1 - Coração")
print("2 - Flor")
print("3 - Estrela")
print("4 - Espiral")

escolha = input("Digite o número: ")

if escolha == '1':
    coracao.coracao()
elif escolha == '2':
    flor.flor()
elif escolha == '3':
    estrela.estrela()
elif escolha == '4':
    espiral.espiral()
else:
    print("Opção inválida")
